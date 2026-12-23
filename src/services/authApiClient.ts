import { auth } from '../lib/firebase';
import { detectFriendlyDeviceLabel } from '../utils/deviceProof';
import {
  broadcastSessionEvent,
  buildRequestProofHeaders,
  clearStoredSessionHandle,
  getOrCreateCandidateKey,
  getStoredDeviceKey,
  getStoredSessionHandle,
  saveStoredSessionHandle,
  signChallengeWithStoredKey,
} from './deviceCryptoService';
import type { ProtectedCourseBundle } from './protectedContentStore';

export type DeviceEnforcementMode = 'off' | 'observe' | 'enforce';

export interface PublicDeviceSummary {
  uid: string;
  email: string;
  hasRegisteredDevice: boolean;
  deviceLabel: string | null;
  registeredAt: string | null;
  lastActiveAt: string | null;
  deviceStatus: 'active' | 'blocked' | 'reset';
  enrollmentState: 'pending' | 'registered' | 'reset';
  hasActiveSession: boolean;
  sessionVersion: number;
  sessionCreatedAt: string | null;
  hasPendingEnrollmentCode: boolean;
  enrollmentCodeExpiresAt: string | null;
  updatedAt: string;
}

export interface ServerAuthSession {
  ok: true;
  authenticated: true;
  emailVerified: true;
  approved: true;
  isAdmin: boolean;
  isAdminBootstrapEligible?: boolean;
  adminBootstrapEnabled?: boolean;
  adminBootstrapExpired?: boolean;
  enforcementMode?: DeviceEnforcementMode;
  requireEnrollmentCode?: boolean;
  requireAdminDevice?: boolean;
  hasPendingEnrollmentCode?: boolean;
  deviceProofVerified?: boolean;
  device?: PublicDeviceSummary | null;
  user: {
    uid: string;
    email: string;
    name?: string;
  };
  verifiedAt: string;
}

export interface ProtectedCourseBootstrap {
  ok: true;
  user: {
    uid: string;
    email: string;
    isAdmin: boolean;
  };
  deviceVerificationStatus?: 'verified' | 'enrollment_pending' | 'enforcement_off';
  enforcementMode?: DeviceEnforcementMode;
  curriculum: {
    totalLessons: number;
    totalModules: number;
    mockExamIds: string[];
    termTestIds: string[];
  };
  resources: Array<{
    id: string;
    title: string;
    filename: string;
    category: string;
  }>;
  issuedAt: string;
}

export class AuthApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly email?: string;
  readonly registeredDeviceLabel?: string | null;
  readonly lastActiveAt?: string | null;

  constructor(
    status: number,
    code: string,
    message: string,
    email?: string,
    meta?: { registeredDeviceLabel?: string | null; lastActiveAt?: string | null }
  ) {
    super(message);
    this.name = 'AuthApiError';
    this.status = status;
    this.code = code;
    this.email = email;
    this.registeredDeviceLabel = meta?.registeredDeviceLabel ?? null;
    this.lastActiveAt = meta?.lastActiveAt ?? null;
  }
}

type SessionInvalidationListener = (info: {
  status: number;
  code: string;
  message: string;
  email?: string;
  registeredDeviceLabel?: string | null;
  lastActiveAt?: string | null;
}) => void;

let sessionInvalidationListener: SessionInvalidationListener | null = null;

export function registerSessionInvalidationListener(listener: SessionInvalidationListener | null): void {
  sessionInvalidationListener = listener;
}

async function getFreshBearerToken(forceRefresh: boolean): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new AuthApiError(401, 'UNAUTHENTICATED', 'Authentication required. Please sign in.');
  }
  try {
    return await user.getIdToken(forceRefresh);
  } catch (err) {
    throw new AuthApiError(
      401,
      'TOKEN_EXPIRED',
      err instanceof Error ? err.message : 'Unable to refresh authentication token.'
    );
  }
}

const GLOBAL_INVALIDATION_CODES = new Set([
  'TOKEN_EXPIRED',
  'TOKEN_INVALID',
  'UNAUTHENTICATED',
  'EMAIL_NOT_VERIFIED',
  'EMAIL_NOT_APPROVED',
  'ACCESS_REVOKED',
  'ACCOUNT_DISABLED',
  'SESSION_REPLACED',
  'SESSION_EXPIRED',
  'DEVICE_MISMATCH',
  'DEVICE_ALREADY_REGISTERED',
  'DEVICE_NOT_REGISTERED',
  'DEVICE_PROOF_INVALID',
]);

/**
 * Centralized authenticated API client.
 * Automatically attaches:
 * - Fresh Firebase ID token (`Authorization: Bearer ...`)
 * - Active session handle + ECDSA P-256 cryptographic device proof headers (when this browser holds a registered device key & active session)
 */
export async function authenticatedFetch(
  input: string,
  init: RequestInit = {},
  options: { skipGlobalInvalidation?: boolean; skipDeviceProof?: boolean } = {}
): Promise<Response> {
  const currentUser = auth.currentUser;
  const uid = currentUser?.uid ?? null;

  const sendSigned = async (token: string): Promise<Response> => {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    headers.set('Cache-Control', 'no-store');

    if (!options.skipDeviceProof && uid) {
      const sessionHandle = getStoredSessionHandle(uid);
      const keyRecord = sessionHandle ? await getStoredDeviceKey(uid) : null;
      if (sessionHandle && keyRecord) {
        const proofHeaders = await buildRequestProofHeaders({
          record: keyRecord,
          sessionId: sessionHandle.sessionId,
          method: init.method || 'GET',
          urlOrPath: input,
          body: init.body,
        });
        for (const [k, v] of Object.entries(proofHeaders)) {
          headers.set(k, v);
        }
      }
    }

    return fetch(input, { ...init, headers });
  };

  let token = await getFreshBearerToken(false);
  let response = await sendSigned(token);

  // Retry once on 401 token expiry (NEVER retry device mismatch / session replaced / replay)
  if (response.status === 401) {
    let errorCode = '';
    try {
      const peek = (await response.clone().json()) as { code?: string };
      errorCode = peek.code || '';
    } catch {
      errorCode = '';
    }
    const isTokenIssue = !errorCode || errorCode === 'TOKEN_EXPIRED' || errorCode === 'TOKEN_INVALID';
    if (isTokenIssue) {
      try {
        token = await getFreshBearerToken(true);
        response = await sendSigned(token);
      } catch (refreshErr) {
        if (!options.skipGlobalInvalidation && sessionInvalidationListener) {
          sessionInvalidationListener({
            status: 401,
            code: 'TOKEN_EXPIRED',
            message: 'Your session has expired. Please sign in again.',
          });
        }
        throw refreshErr;
      }
    }
  }

  if ((response.status === 401 || response.status === 403) && !options.skipGlobalInvalidation) {
    try {
      const cloned = response.clone();
      const body = (await cloned.json()) as {
        code?: string;
        error?: string;
        email?: string;
        registeredDeviceLabel?: string | null;
        lastActiveAt?: string | null;
      };
      if (body.code && GLOBAL_INVALIDATION_CODES.has(body.code)) {
        sessionInvalidationListener?.({
          status: response.status,
          code: body.code,
          message: body.error || 'Access denied.',
          email: body.email,
          registeredDeviceLabel: body.registeredDeviceLabel ?? null,
          lastActiveAt: body.lastActiveAt ?? null,
        });
      }
    } catch {
      // Ignore non-JSON error payloads
    }
  }

  return response;
}

export async function verifyServerSession(
  forceRefreshToken = false,
  allowStaleVerificationRetry = true
): Promise<ServerAuthSession> {
  const token = await getFreshBearerToken(forceRefreshToken);
  const currentUser = auth.currentUser;
  const headers = new Headers({
    Authorization: `Bearer ${token}`,
    'Cache-Control': 'no-store',
  });

  if (currentUser?.uid) {
    const sessionHandle = getStoredSessionHandle(currentUser.uid);
    const keyRecord = sessionHandle ? await getStoredDeviceKey(currentUser.uid) : null;
    if (sessionHandle && keyRecord) {
      const proofHeaders = await buildRequestProofHeaders({
        record: keyRecord,
        sessionId: sessionHandle.sessionId,
        method: 'GET',
        urlOrPath: '/api/auth/session',
      });
      for (const [k, v] of Object.entries(proofHeaders)) {
        headers.set(k, v);
      }
    }
  }

  const response = await fetch('/api/auth/session', { method: 'GET', headers });
  const data = (await response.json()) as Partial<ServerAuthSession> & {
    code?: string;
    error?: string;
    email?: string;
    registeredDeviceLabel?: string | null;
    lastActiveAt?: string | null;
  };

  if (!response.ok || !data.ok || !data.approved) {
    // If Firebase reports the user is already verified but the ID token held a stale claim,
    // reload the user, force-refresh the signed ID token, and retry server verification ONCE.
    // Never sends an email and never fakes email_verified.
    if (
      allowStaleVerificationRetry &&
      response.status === 403 &&
      data.code === 'EMAIL_NOT_VERIFIED' &&
      auth.currentUser
    ) {
      try {
        await auth.currentUser.reload();
        if (auth.currentUser.emailVerified) {
          return await verifyServerSession(true, false);
        }
      } catch {
        // Fall through to report the original server verification result safely
      }
    }

    throw new AuthApiError(
      response.status,
      data.code || (response.status === 401 ? 'TOKEN_INVALID' : 'EMAIL_NOT_APPROVED'),
      data.error || 'Access could not be verified.',
      data.email,
      {
        registeredDeviceLabel: data.registeredDeviceLabel,
        lastActiveAt: data.lastActiveAt,
      }
    );
  }

  return data as ServerAuthSession;
}

async function requestDeviceChallenge(purpose: 'enroll' | 'session'): Promise<string> {
  const resp = await authenticatedFetch(
    '/api/device/challenge',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ purpose }),
    },
    { skipGlobalInvalidation: true, skipDeviceProof: true }
  );
  const data = (await resp.json()) as { ok?: boolean; nonce?: string; code?: string; error?: string };
  if (!resp.ok || !data.ok || !data.nonce) {
    throw new AuthApiError(resp.status, data.code || 'CHALLENGE_FAILED', data.error || 'Unable to start device verification.');
  }
  return data.nonce;
}

async function checkServerEnrollmentStatus(): Promise<PublicDeviceSummary | null> {
  try {
    const resp = await authenticatedFetch(
      '/api/device/status',
      { method: 'GET' },
      { skipGlobalInvalidation: true, skipDeviceProof: true }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as { ok?: boolean; summary?: PublicDeviceSummary };
    return data.ok && data.summary ? data.summary : null;
  } catch {
    return null;
  }
}

export async function enrollCurrentDevice(
  enrollmentCode?: string,
  options: { adminBootstrapSecret?: string } = {}
): Promise<{
  sessionId: string;
  sessionVersion: number;
  summary: PublicDeviceSummary;
}> {
  const user = auth.currentUser;
  if (!user) {
    throw new AuthApiError(401, 'UNAUTHENTICATED', 'Please sign in first.');
  }

  // Reuse an existing local key if present — NEVER overwrite an existing private key
  // before the server confirms enrollment state!
  const keyRecord = await getOrCreateCandidateKey(user.uid);
  const nonce = await requestDeviceChallenge('enroll');
  const signature = await signChallengeWithStoredKey(keyRecord, 'enroll', nonce);
  const deviceLabel = detectFriendlyDeviceLabel();

  const bootstrapSecret = options.adminBootstrapSecret?.trim() || undefined;
  let resp: Response;
  try {
    resp = await authenticatedFetch(
      '/api/device/enroll',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeNonce: nonce,
          signature,
          publicKeyJwk: keyRecord.publicKeyJwk,
          deviceLabel,
          enrollmentCode: enrollmentCode?.trim() || undefined,
          adminBootstrapSecret: bootstrapSecret,
        }),
      },
      { skipGlobalInvalidation: true, skipDeviceProof: true }
    );
  } catch (networkErr) {
    // Ambiguous network error: check server status to see if registration actually succeeded
    const statusSummary = await checkServerEnrollmentStatus();
    if (statusSummary?.hasRegisteredDevice) {
      try {
        return await createOrRotateDeviceSession();
      } catch {
        // Fall through to report network error without overwriting local key
      }
    }
    throw new AuthApiError(
      503,
      'DEVICE_SERVICE_UNAVAILABLE',
      networkErr instanceof Error
        ? 'Connection was interrupted during device registration. Please check your internet connection and retry.'
        : 'Unable to reach device verification service.'
    );
  }

  const data = (await resp.json()) as {
    ok?: boolean;
    sessionId?: string;
    sessionVersion?: number;
    summary?: PublicDeviceSummary;
    code?: string;
    error?: string;
    registeredDeviceLabel?: string | null;
    lastActiveAt?: string | null;
  };
  if (!resp.ok || !data.ok || !data.sessionId || !data.summary) {
    throw new AuthApiError(
      resp.status,
      data.code || 'ENROLLMENT_FAILED',
      data.error || 'Device registration could not be completed.',
      user.email || undefined,
      {
        registeredDeviceLabel: data.registeredDeviceLabel,
        lastActiveAt: data.lastActiveAt,
      }
    );
  }

  saveStoredSessionHandle({
    uid: user.uid,
    sessionId: data.sessionId,
    sessionVersion: data.sessionVersion || 1,
    updatedAt: new Date().toISOString(),
  });
  broadcastSessionEvent({
    type: 'session_created',
    uid: user.uid,
    sessionId: data.sessionId,
    sessionVersion: data.sessionVersion || 1,
  });

  return {
    sessionId: data.sessionId,
    sessionVersion: data.sessionVersion || 1,
    summary: data.summary,
  };
}

export async function createOrRotateDeviceSession(): Promise<{
  sessionId: string;
  sessionVersion: number;
  summary: PublicDeviceSummary;
}> {
  const user = auth.currentUser;
  if (!user) {
    throw new AuthApiError(401, 'UNAUTHENTICATED', 'Please sign in first.');
  }

  const keyRecord = await getStoredDeviceKey(user.uid);
  if (!keyRecord) {
    throw new AuthApiError(
      403,
      'DEVICE_KEY_MISSING',
      'This browser no longer holds the registered security key for your account.'
    );
  }

  const nonce = await requestDeviceChallenge('session');
  const signature = await signChallengeWithStoredKey(keyRecord, 'session', nonce);
  const deviceLabel = detectFriendlyDeviceLabel();

  const resp = await authenticatedFetch(
    '/api/device/session',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeNonce: nonce,
        signature,
        publicKeyThumbprint: keyRecord.publicKeyThumbprint,
        deviceLabel,
      }),
    },
    { skipGlobalInvalidation: true, skipDeviceProof: true }
  );
  const data = (await resp.json()) as {
    ok?: boolean;
    sessionId?: string;
    sessionVersion?: number;
    summary?: PublicDeviceSummary;
    code?: string;
    error?: string;
    registeredDeviceLabel?: string | null;
    lastActiveAt?: string | null;
  };
  if (!resp.ok || !data.ok || !data.sessionId || !data.summary) {
    throw new AuthApiError(
      resp.status,
      data.code || 'DEVICE_MISMATCH',
      data.error || 'This account is already registered on another device.',
      user.email || undefined,
      {
        registeredDeviceLabel: data.registeredDeviceLabel,
        lastActiveAt: data.lastActiveAt,
      }
    );
  }

  saveStoredSessionHandle({
    uid: user.uid,
    sessionId: data.sessionId,
    sessionVersion: data.sessionVersion || 1,
    updatedAt: new Date().toISOString(),
  });
  broadcastSessionEvent({
    type: 'session_created',
    uid: user.uid,
    sessionId: data.sessionId,
    sessionVersion: data.sessionVersion || 1,
  });

  return {
    sessionId: data.sessionId,
    sessionVersion: data.sessionVersion || 1,
    summary: data.summary,
  };
}

export async function logoutDeviceSessionOnServer(uid: string): Promise<void> {
  // Read the local session handle BEFORE clearing it so we can send a cryptographically signed logout
  const handle = getStoredSessionHandle(uid);
  const canSendSignedLogout = Boolean(auth.currentUser && handle?.sessionId);

  try {
    if (canSendSignedLogout && handle) {
      const controller = new AbortController();
      const timeoutId = globalThis.setTimeout(() => controller.abort(), 4000);
      try {
        await authenticatedFetch(
          '/api/device/logout',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessionId: handle.sessionId }),
            signal: controller.signal,
          },
          { skipGlobalInvalidation: true, skipDeviceProof: false }
        );
      } finally {
        globalThis.clearTimeout(timeoutId);
      }
    }
  } catch {
    // Non-blocking on sign out; private device key in IndexedDB is ALWAYS preserved
  } finally {
    clearStoredSessionHandle(uid);
    broadcastSessionEvent({ type: 'session_logout', uid });
  }
}

export async function fetchProtectedCourseBootstrap(): Promise<ProtectedCourseBootstrap> {
  const response = await authenticatedFetch('/api/course/bootstrap', { method: 'GET' });
  const data = (await response.json()) as Partial<ProtectedCourseBootstrap> & {
    code?: string;
    error?: string;
    email?: string;
    registeredDeviceLabel?: string | null;
    lastActiveAt?: string | null;
  };
  if (!response.ok || !data.ok) {
    throw new AuthApiError(
      response.status,
      data.code || 'ACCESS_DENIED',
      data.error || 'Unable to load protected course resources.',
      data.email,
      {
        registeredDeviceLabel: data.registeredDeviceLabel,
        lastActiveAt: data.lastActiveAt,
      }
    );
  }
  return data as ProtectedCourseBootstrap;
}

export async function fetchProtectedCourseBundle(): Promise<ProtectedCourseBundle> {
  const response = await authenticatedFetch('/api/course/bundle', { method: 'GET' });
  const data = (await response.json()) as {
    ok?: boolean;
    bundle?: ProtectedCourseBundle;
    code?: string;
    error?: string;
    email?: string;
    registeredDeviceLabel?: string | null;
    lastActiveAt?: string | null;
  };
  if (!response.ok || !data.ok || !data.bundle) {
    throw new AuthApiError(
      response.status,
      data.code || 'CONTENT_UNAVAILABLE',
      data.error || 'Unable to load protected course content right now.',
      data.email,
      {
        registeredDeviceLabel: data.registeredDeviceLabel,
        lastActiveAt: data.lastActiveAt,
      }
    );
  }
  return data.bundle;
}
