import firebaseConfig from '../firebase-applet-config.json';
import {
  ADMIN_REAUTH_MAX_AGE_SECONDS,
  extractProofHeaders,
  generateEnrollmentCode,
  generateSecureNonce,
  hashEnrollmentCode,
  sha256Hex,
} from '../src/utils/deviceProof.ts';
import {
  getProtectedCourseBundle,
  getProtectedLessonById,
  getProtectedLessonsSummary,
  getProtectedMockOrTermById,
} from './courseContent.ts';
import {
  extractBearerToken,
  FirebaseTokenVerificationError,
  normalizeEmail,
  verifyFirebaseIdToken,
  type FirebaseJwtClaims,
  type VerifyFirebaseTokenOptions,
} from './firebaseJwt.ts';
import type {
  DeviceAuditEntry,
  DurableObjectNamespaceLike,
  PublicDeviceSummary,
} from './studentDeviceDO.ts';

export type DeviceEnforcementMode = 'off' | 'observe' | 'enforce';

export interface KVNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
  list?(options?: { prefix?: string; cursor?: string; limit?: number }): Promise<{
    keys: Array<{ name: string }>;
    list_complete: boolean;
    cursor?: string;
  }>;
}

export interface R2ObjectBodyLike {
  body: ReadableStream<Uint8Array> | BodyInit | null;
  httpMetadata?: {
    contentType?: string;
  };
}

export interface R2BucketLike {
  get(key: string): Promise<R2ObjectBodyLike | null>;
}

export interface WorkerApiEnv {
  NODE_ENV?: string;
  ENGI_LICENCE_SECRET?: string;
  YOUTUBE_API_KEY?: string;
  FIREBASE_PROJECT_ID?: string;
  ADMIN_EMAILS?: string;
  ADMIN_BOOTSTRAP_SECRET?: string;
  ADMIN_BOOTSTRAP_EXPIRES_AT?: string;
  REQUIRE_ADMIN_DEVICE?: string;
  DEVICE_ENFORCEMENT_MODE?: string;
  REQUIRE_ENROLLMENT_CODE?: string;
  APPROVED_STUDENTS_KV?: KVNamespaceLike;
  STUDENT_DEVICE_DO?: DurableObjectNamespaceLike;
  PRIVATE_RESOURCES_R2?: R2BucketLike;
  /** Optional test/override options for deterministic JWT verification tests */
  tokenVerifierOptions?: Partial<VerifyFirebaseTokenOptions>;
}

export interface ApprovedEmailRecord {
  email: string;
  status: 'approved' | 'revoked';
  fullName?: string;
  note?: string;
  addedBy: string;
  addedAt: string;
  updatedAt: string;
  revokedBy?: string;
  revokedAt?: string;
}

export interface AuthenticatedStudentContext {
  claims: FirebaseJwtClaims;
  email: string;
  uid: string;
  isAdmin: boolean;
  approvalRecord: ApprovedEmailRecord | null;
}

export interface DeviceVerifiedContext extends AuthenticatedStudentContext {
  deviceSummary: PublicDeviceSummary | null;
  enforcementMode: DeviceEnforcementMode;
  deviceVerificationStatus: 'verified' | 'enrollment_pending' | 'enforcement_off';
}

interface PendingPreUidCodeRecord {
  email: string;
  codeHash: string;
  codeSalt: string;
  expiresAtMs: number;
  issuedBy: string;
  issuedAt: string;
  issuedAtMs?: number;
}

interface YouTubeCacheEntry {
  fetchedAt: number;
  payload: unknown;
}

const youtubePlaylistCache = new Map<string, YouTubeCacheEntry>();
const YT_CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_JSON_BODY_BYTES = 1024 * 1024;

const APPROVED_KEY_PREFIX = 'approved:';
const DISABLED_EMAIL_PREFIX = 'disabled_email:';
const DISABLED_UID_PREFIX = 'disabled_uid:';
const ADMIN_ROLE_PREFIX = 'admin_role:';
const UID_BY_EMAIL_PREFIX = 'uid_by_email:';
const PENDING_CODE_PREFIX = 'pending_enroll_code:';

export const PRIVATE_RESOURCE_CATALOG = [
  {
    id: 'icap-ecs-syllabus',
    title: 'ICAP English Communication Skills Syllabus',
    filename: 'English-Communication-Skills-Syllabus_22a860e2.pdf',
    category: 'Official Syllabus',
  },
  {
    id: 'icap-ecs-faqs',
    title: 'ICAP ECS Frequently Asked Questions',
    filename: 'faqs_390712b9.pdf',
    category: 'Exam Guidance',
  },
  {
    id: 'icap-practice-test',
    title: 'Practice Test — English Communication Course',
    filename: 'practice-test-english-communication-course_c1df6634.pdf',
    category: 'Practice Paper',
  },
  {
    id: 'aptis-writing-key',
    title: 'Aptis General — Practice Test Writing Answer Key',
    filename: 'aptis_general_-_practice_test_answer_key_writing_777f661e.pdf',
    category: 'Writing Reference',
  },
  {
    id: 'core-curriculum',
    title: 'British Council / EAQUALS Core Curriculum',
    filename: 'EAQUALS_British_Council_Core_Curriculum_April2011_f539167e.pdf',
    category: 'Curriculum Reference',
  },
  {
    id: 'core-inventory-v2',
    title: 'British Council / EAQUALS Core Inventory v2',
    filename: 'pub-british-council-eaquals-core-inventoryv2_0b72774f.pdf',
    category: 'Curriculum Reference',
  },
  {
    id: 'core-inventory-posters',
    title: 'Core Inventory CEFR Posters (2018 Update)',
    filename: 'Core-Inventory-Posters-2018-update_65584df3.pdf',
    category: 'Curriculum Reference',
  },
] as const;

export interface DeviceEnforcementConfigStatus {
  mode: DeviceEnforcementMode;
  requireEnrollmentCode: boolean;
  requireAdminDevice: boolean;
  valid: boolean;
  error?: string;
}

const DEVICE_DO_TIMEOUT_MS = 8000;

export function inspectDeviceEnforcementConfig(env: WorkerApiEnv): DeviceEnforcementConfigStatus {
  const rawMode = (env.DEVICE_ENFORCEMENT_MODE ?? '').trim().toLowerCase();
  let mode: DeviceEnforcementMode = 'observe';
  if (rawMode === '') {
    mode = 'observe';
  } else if (rawMode === 'off' || rawMode === 'observe' || rawMode === 'enforce') {
    mode = rawMode;
  } else {
    return {
      mode: 'enforce',
      requireEnrollmentCode: true,
      requireAdminDevice: true,
      valid: false,
      error: `Invalid DEVICE_ENFORCEMENT_MODE value "${rawMode}". Expected "off", "observe", or "enforce".`,
    };
  }

  const rawRequire = (env.REQUIRE_ENROLLMENT_CODE ?? '').trim().toLowerCase();
  let requireEnrollmentCode = mode === 'enforce';
  if (rawRequire === '') {
    requireEnrollmentCode = mode === 'enforce';
  } else if (rawRequire === 'true' || rawRequire === '1') {
    requireEnrollmentCode = true;
  } else if (rawRequire === 'false' || rawRequire === '0') {
    requireEnrollmentCode = false;
  } else {
    return {
      mode,
      requireEnrollmentCode: true,
      requireAdminDevice: true,
      valid: false,
      error: `Invalid REQUIRE_ENROLLMENT_CODE value "${rawRequire}". Expected "true", "false", "1", or "0".`,
    };
  }

  const rawAdminReq = (env.REQUIRE_ADMIN_DEVICE ?? '').trim().toLowerCase();
  let requireAdminDevice = true;
  if (rawAdminReq === '' || rawAdminReq === 'true' || rawAdminReq === '1') {
    requireAdminDevice = true;
  } else if (rawAdminReq === 'false' || rawAdminReq === '0') {
    requireAdminDevice = false;
  } else {
    return {
      mode,
      requireEnrollmentCode,
      requireAdminDevice: true,
      valid: false,
      error: `Invalid REQUIRE_ADMIN_DEVICE value "${rawAdminReq}". Expected "true", "false", "1", or "0".`,
    };
  }

  if ((mode === 'enforce' || requireAdminDevice) && !env.STUDENT_DEVICE_DO) {
    return {
      mode,
      requireEnrollmentCode,
      requireAdminDevice,
      valid: false,
      error:
        mode === 'enforce'
          ? 'DEVICE_ENFORCEMENT_MODE is "enforce" but STUDENT_DEVICE_DO binding is missing.'
          : 'REQUIRE_ADMIN_DEVICE is enabled but STUDENT_DEVICE_DO binding is missing.',
    };
  }

  return { mode, requireEnrollmentCode, requireAdminDevice, valid: true };
}

export function resolveDeviceEnforcementMode(env: WorkerApiEnv): DeviceEnforcementMode {
  return inspectDeviceEnforcementConfig(env).mode;
}

export function resolveRequireEnrollmentCode(env: WorkerApiEnv): boolean {
  return inspectDeviceEnforcementConfig(env).requireEnrollmentCode;
}

interface AdminBootstrapConfigStatus {
  enabled: boolean;
  expired: boolean;
  configured: boolean;
}

function inspectAdminBootstrapConfig(env: WorkerApiEnv, nowMs = Date.now()): AdminBootstrapConfigStatus {
  const secret = (env.ADMIN_BOOTSTRAP_SECRET || '').trim();
  if (!secret) {
    return { enabled: false, expired: false, configured: false };
  }
  const rawExpiry = (env.ADMIN_BOOTSTRAP_EXPIRES_AT || '').trim();
  if (!rawExpiry) {
    return { enabled: false, expired: true, configured: true };
  }
  const numeric = Number(rawExpiry);
  const expiresMs =
    Number.isFinite(numeric) && /^\d+$/.test(rawExpiry) ? numeric : Date.parse(rawExpiry);
  if (!Number.isFinite(expiresMs) || expiresMs <= 0) {
    return { enabled: false, expired: true, configured: true };
  }
  if (nowMs > expiresMs) {
    return { enabled: false, expired: true, configured: true };
  }
  return { enabled: true, expired: false, configured: true };
}

function misconfiguredResponse(error: string): Response {
  return jsonResponse(
    {
      ok: false,
      code: 'SERVER_MISCONFIGURED',
      error: 'Security verification configuration is invalid on this server. Contact the administrator.',
      ...(error ? { detail: error } : {}),
    },
    503
  );
}

function deviceServiceUnavailableResponse(message?: string): Response {
  return jsonResponse(
    {
      ok: false,
      code: 'DEVICE_SERVICE_UNAVAILABLE',
      error: message || 'Device verification service is temporarily unavailable. Please retry in a moment.',
    },
    503
  );
}

export function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'strict-origin-when-cross-origin',
      ...extraHeaders,
    },
  });
}

function timingSafeEqualString(a: string, b: string): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254;
}

function resolveProjectId(env: WorkerApiEnv): string {
  return (env.FIREBASE_PROJECT_ID || firebaseConfig.projectId || '').trim();
}

function parseAdminEmailSet(env: WorkerApiEnv): Set<string> {
  const set = new Set<string>();
  const raw = env.ADMIN_EMAILS || '';
  for (const part of raw.split(/[,;\s]+/)) {
    const normalized = normalizeEmail(part);
    if (normalized && isValidEmailFormat(normalized)) {
      set.add(normalized);
    }
  }
  return set;
}

async function readJsonBodySafe(
  request: Request
): Promise<{ ok: true; data: Record<string, unknown>; rawText: string } | { ok: false; response: Response }> {
  const contentLength = Number(request.headers.get('content-length') || '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_JSON_BODY_BYTES) {
    return {
      ok: false,
      response: jsonResponse({ ok: false, code: 'PAYLOAD_TOO_LARGE', error: 'Request payload exceeds maximum allowed size.' }, 413),
    };
  }
  try {
    const rawText = await request.text();
    if (rawText.length > MAX_JSON_BODY_BYTES) {
      return {
        ok: false,
        response: jsonResponse({ ok: false, code: 'PAYLOAD_TOO_LARGE', error: 'Request payload exceeds maximum allowed size.' }, 413),
      };
    }
    const parsed = rawText ? (JSON.parse(rawText) as unknown) : {};
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        ok: false,
        response: jsonResponse({ ok: false, code: 'INVALID_BODY', error: 'Invalid JSON request payload.' }, 400),
      };
    }
    return { ok: true, data: parsed as Record<string, unknown>, rawText };
  } catch {
    return {
      ok: false,
      response: jsonResponse({ ok: false, code: 'INVALID_BODY', error: 'Invalid JSON request payload.' }, 400),
    };
  }
}

async function computeRequestBodyHash(
  request: Request
): Promise<{ ok: true; hash: string } | { ok: false; response: Response }> {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return { ok: true, hash: await sha256Hex('') };
  }
  try {
    const cloned = request.clone();
    const buf = new Uint8Array(await cloned.arrayBuffer());
    return { ok: true, hash: await sha256Hex(buf) };
  } catch {
    return {
      ok: false,
      response: jsonResponse(
        {
          ok: false,
          code: 'BODY_HASH_FAILED',
          error: 'Unable to verify request payload integrity. Please retry.',
        },
        400
      ),
    };
  }
}

async function readApprovalRecord(
  kv: KVNamespaceLike,
  email: string
): Promise<ApprovedEmailRecord | null> {
  const raw = await kv.get(`${APPROVED_KEY_PREFIX}${email}`);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ApprovedEmailRecord>;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.status !== 'string') {
      return null;
    }
    return {
      email: normalizeEmail(parsed.email || email),
      status: parsed.status === 'revoked' ? 'revoked' : 'approved',
      fullName: typeof parsed.fullName === 'string' ? parsed.fullName : undefined,
      note: typeof parsed.note === 'string' ? parsed.note : undefined,
      addedBy: typeof parsed.addedBy === 'string' ? parsed.addedBy : 'admin',
      addedAt: typeof parsed.addedAt === 'string' ? parsed.addedAt : new Date().toISOString(),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      revokedBy: typeof parsed.revokedBy === 'string' ? parsed.revokedBy : undefined,
      revokedAt: typeof parsed.revokedAt === 'string' ? parsed.revokedAt : undefined,
    };
  } catch {
    return null;
  }
}

async function readPendingPreUidCode(
  kv: KVNamespaceLike,
  email: string
): Promise<PendingPreUidCodeRecord | null> {
  const raw = await kv.get(`${PENDING_CODE_PREFIX}${email}`);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as PendingPreUidCodeRecord;
    if (!parsed || typeof parsed.codeHash !== 'string' || typeof parsed.expiresAtMs !== 'number') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function getStudentDeviceStub(env: WorkerApiEnv, uid: string) {
  if (!env.STUDENT_DEVICE_DO) return null;
  const id = env.STUDENT_DEVICE_DO.idFromName(uid);
  return env.STUDENT_DEVICE_DO.get(id);
}

type DeviceDOResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: 503; code: 'DEVICE_SERVICE_UNAVAILABLE'; error: string };

async function callDeviceDO<T = Record<string, unknown>>(
  env: WorkerApiEnv,
  uid: string,
  action: string,
  payload: Record<string, unknown>
): Promise<DeviceDOResult<T>> {
  const stub = getStudentDeviceStub(env, uid);
  if (!stub) {
    return {
      ok: false,
      status: 503,
      code: 'DEVICE_SERVICE_UNAVAILABLE',
      error: 'Device verification storage is not configured on this server.',
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), DEVICE_DO_TIMEOUT_MS);
  try {
    const reqInit: RequestInit = {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...payload, uid }),
      signal: controller.signal,
    };
    const resp = await stub.fetch(new Request(`https://student-device.internal${action}`, reqInit));
    const parsed = (await resp.json()) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        ok: false,
        status: 503,
        code: 'DEVICE_SERVICE_UNAVAILABLE',
        error: 'Device verification service returned an unexpected response.',
      };
    }
    return { ok: true, status: resp.status, data: parsed as T };
  } catch {
    return {
      ok: false,
      status: 503,
      code: 'DEVICE_SERVICE_UNAVAILABLE',
      error: 'Device verification service is temporarily unavailable. Please retry in a moment.',
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function authenticateApprovedRequest(
  request: Request,
  env: WorkerApiEnv
): Promise<{ ok: true; context: AuthenticatedStudentContext } | { ok: false; response: Response }> {
  const token = extractBearerToken(request);
  if (!token) {
    return {
      ok: false,
      response: jsonResponse(
        {
          ok: false,
          code: 'TOKEN_MISSING',
          error: 'Authentication required. Please sign in with your verified Engi Premium account.',
        },
        401
      ),
    };
  }

  const projectId = resolveProjectId(env);
  if (!projectId) {
    return {
      ok: false,
      response: jsonResponse(
        {
          ok: false,
          code: 'SERVER_MISCONFIGURED',
          error: 'Firebase project configuration is missing on the server.',
        },
        500
      ),
    };
  }

  let claims: FirebaseJwtClaims;
  try {
    claims = await verifyFirebaseIdToken(token, {
      projectId,
      ...env.tokenVerifierOptions,
    });
  } catch (err) {
    if (err instanceof FirebaseTokenVerificationError) {
      return {
        ok: false,
        response: jsonResponse(
          {
            ok: false,
            code: err.code,
            error: err.message,
            email: err.email,
          },
          err.httpStatus
        ),
      };
    }
    return {
      ok: false,
      response: jsonResponse(
        {
          ok: false,
          code: 'TOKEN_INVALID',
          error: 'Unable to verify authentication token.',
        },
        401
      ),
    };
  }

  const kv = env.APPROVED_STUDENTS_KV;
  if (!kv) {
    return {
      ok: false,
      response: jsonResponse(
        {
          ok: false,
          code: 'ALLOWLIST_UNAVAILABLE',
          error: 'Approved student allowlist storage (Cloudflare KV) is not configured.',
        },
        503
      ),
    };
  }

  const normalizedEmail = normalizeEmail(claims.email);

  const [disabledByUid, disabledByEmail, kvAdminRole, approvalRecord] = await Promise.all([
    kv.get(`${DISABLED_UID_PREFIX}${claims.sub}`),
    kv.get(`${DISABLED_EMAIL_PREFIX}${normalizedEmail}`),
    kv.get(`${ADMIN_ROLE_PREFIX}${normalizedEmail}`),
    readApprovalRecord(kv, normalizedEmail),
  ]);

  if (disabledByUid || disabledByEmail) {
    return {
      ok: false,
      response: jsonResponse(
        {
          ok: false,
          code: 'ACCOUNT_DISABLED',
          email: normalizedEmail,
          error: 'This student account has been disabled by the course administrator.',
        },
        403
      ),
    };
  }

  const adminEmailSet = parseAdminEmailSet(env);
  const isAdmin =
    claims.admin === true ||
    adminEmailSet.has(normalizedEmail) ||
    kvAdminRole === 'active';

  if (approvalRecord && approvalRecord.status === 'revoked') {
    return {
      ok: false,
      response: jsonResponse(
        {
          ok: false,
          code: 'ACCESS_REVOKED',
          email: normalizedEmail,
          error:
            'Your course access has been revoked by the administrator. Contact your course administrator to restore access.',
        },
        403
      ),
    };
  }

  const isApproved = approvalRecord?.status === 'approved' || isAdmin;
  if (!isApproved) {
    return {
      ok: false,
      response: jsonResponse(
        {
          ok: false,
          code: 'EMAIL_NOT_APPROVED',
          email: normalizedEmail,
          error:
            'Your email address is verified, but it has not been approved by the Engi Premium course administrator yet.',
        },
        403
      ),
    };
  }

  // Record non-authoritative email -> UID directory mapping for admin lookup
  const mappedUid = await kv.get(`${UID_BY_EMAIL_PREFIX}${normalizedEmail}`);
  if (mappedUid !== claims.sub) {
    await kv.put(`${UID_BY_EMAIL_PREFIX}${normalizedEmail}`, claims.sub);
  }

  return {
    ok: true,
    context: {
      claims,
      email: normalizedEmail,
      uid: claims.sub,
      isAdmin,
      approvalRecord,
    },
  };
}

/**
 * Full server-side authorization gate for protected course endpoints and resources:
 * 1. Valid Firebase ID token + verified email
 * 2. KV allowlist / revoked / disabled verification
 * 3. Per-student Durable Object device registration, active session & replay-protected ECDSA proof
 */
export async function authenticateDeviceRequest(
  request: Request,
  env: WorkerApiEnv,
  options: { forceEnforceDevice?: boolean } = {}
): Promise<{ ok: true; context: DeviceVerifiedContext } | { ok: false; response: Response }> {
  const cfg = inspectDeviceEnforcementConfig(env);
  if (!cfg.valid) {
    return { ok: false, response: misconfiguredResponse(cfg.error || '') };
  }

  const auth = await authenticateApprovedRequest(request, env);
  if (!auth.ok) return auth;

  const mode = cfg.mode;
  const effectiveMode: DeviceEnforcementMode = options.forceEnforceDevice ? 'enforce' : mode;
  if (effectiveMode === 'off') {
    return {
      ok: true,
      context: {
        ...auth.context,
        deviceSummary: null,
        enforcementMode: mode,
        deviceVerificationStatus: 'enforcement_off',
      },
    };
  }

  if (!env.STUDENT_DEVICE_DO) {
    if (effectiveMode === 'enforce') {
      return { ok: false, response: deviceServiceUnavailableResponse() };
    }
    return {
      ok: true,
      context: {
        ...auth.context,
        deviceSummary: null,
        enforcementMode: mode,
        deviceVerificationStatus: 'enrollment_pending',
      },
    };
  }

  const proof = extractProofHeaders(request.headers);

  // In observe mode (when not forced), check status first so unregistered existing students keep studying
  if (!proof) {
    const statusRes = await callDeviceDO<{ ok: boolean; summary?: PublicDeviceSummary; code?: string; error?: string }>(
      env,
      auth.context.uid,
      '/status',
      { email: auth.context.email }
    );
    if (!statusRes.ok || !statusRes.data.ok || !statusRes.data.summary) {
      return {
        ok: false,
        response: deviceServiceUnavailableResponse(
          statusRes.ok ? statusRes.data.error : statusRes.error
        ),
      };
    }

    const summary = statusRes.data.summary;
    if (!summary.hasRegisteredDevice) {
      if (effectiveMode === 'observe') {
        return {
          ok: true,
          context: {
            ...auth.context,
            deviceSummary: summary,
            enforcementMode: mode,
            deviceVerificationStatus: 'enrollment_pending',
          },
        };
      }
      return {
        ok: false,
        response: jsonResponse(
          {
            ok: false,
            code: 'DEVICE_NOT_REGISTERED',
            error: options.forceEnforceDevice
              ? 'Administrators must register their primary browser device before accessing admin controls.'
              : 'Please register this browser to access Engi Premium.',
            summary,
          },
          403
        ),
      };
    }

    return {
      ok: false,
      response: jsonResponse(
        {
          ok: false,
          code: 'DEVICE_PROOF_REQUIRED',
          error: 'Cryptographic device verification is required for this registered account.',
          registeredDeviceLabel: summary.deviceLabel,
          lastActiveAt: summary.lastActiveAt,
        },
        401
      ),
    };
  }

  const url = new URL(request.url);
  const pathAndQuery = `${url.pathname}${url.search}`;
  const hashResult = await computeRequestBodyHash(request);
  if (!hashResult.ok) {
    return hashResult;
  }

  const verifyRes = await callDeviceDO<{
    ok: boolean;
    code?: string;
    error?: string;
    summary?: PublicDeviceSummary;
  }>(env, auth.context.uid, '/verify-proof', {
    email: auth.context.email,
    method: request.method.toUpperCase(),
    pathAndQuery,
    bodyHashHex: hashResult.hash,
    proof,
  });

  if (!verifyRes.ok) {
    return { ok: false, response: deviceServiceUnavailableResponse(verifyRes.error) };
  }

  if (!verifyRes.data.ok) {
    return {
      ok: false,
      response: jsonResponse(
        {
          ok: false,
          code: verifyRes.data.code || 'DEVICE_PROOF_INVALID',
          error: verifyRes.data.error || 'Device verification failed.',
          registeredDeviceLabel: verifyRes.data.summary?.deviceLabel ?? null,
          lastActiveAt: verifyRes.data.summary?.lastActiveAt ?? null,
        },
        verifyRes.status
      ),
    };
  }

  return {
    ok: true,
    context: {
      ...auth.context,
      deviceSummary: verifyRes.data.summary ?? null,
      enforcementMode: mode,
      deviceVerificationStatus: 'verified',
    },
  };
}

/**
 * Strictly requires verified Firebase Administrator authentication AND
 * registered-device cryptographic proof + active session whenever enforcement mode != 'off'.
 * (Legacy ADMIN_API_SECRET / x-admin-secret bypass removed.)
 */
async function authenticateAdminRequest(
  request: Request,
  env: WorkerApiEnv,
  options: { requireRecentAuth?: boolean } = {}
): Promise<{ ok: true; actorEmail: string; context: DeviceVerifiedContext } | { ok: false; response: Response }> {
  const cfg = inspectDeviceEnforcementConfig(env);
  if (!cfg.valid) {
    return { ok: false, response: misconfiguredResponse(cfg.error || '') };
  }

  // Admin device verification is governed independently by REQUIRE_ADMIN_DEVICE (defaults to true).
  // Student rollout modes ("observe" or "off") NEVER weaken administrator device protection.
  const deviceAuth = await authenticateDeviceRequest(request, env, {
    forceEnforceDevice: cfg.requireAdminDevice,
  });
  if (!deviceAuth.ok) {
    return deviceAuth;
  }

  if (!deviceAuth.context.isAdmin) {
    return {
      ok: false,
      response: jsonResponse(
        {
          ok: false,
          code: 'ADMIN_REQUIRED',
          error: 'Administrator permissions are required to perform this action.',
        },
        403
      ),
    };
  }

  if (cfg.requireAdminDevice) {
    if (!env.STUDENT_DEVICE_DO) {
      return { ok: false, response: deviceServiceUnavailableResponse() };
    }
    if (deviceAuth.context.deviceVerificationStatus !== 'verified') {
      return {
        ok: false,
        response: jsonResponse(
          {
            ok: false,
            code: 'DEVICE_NOT_REGISTERED',
            error:
              'Administrators must register their primary browser device before accessing admin controls.',
          },
          403
        ),
      };
    }
  }

  if (options.requireRecentAuth) {
    const nowSeconds = env.tokenVerifierOptions?.nowSeconds ?? Math.floor(Date.now() / 1000);
    const authTime =
      typeof deviceAuth.context.claims.auth_time === 'number'
        ? deviceAuth.context.claims.auth_time
        : 0;
    if (!authTime || nowSeconds - authTime > ADMIN_REAUTH_MAX_AGE_SECONDS) {
      return {
        ok: false,
        response: jsonResponse(
          {
            ok: false,
            code: 'REAUTH_REQUIRED',
            error:
              'For your security, please re-confirm your administrator password before performing this action.',
          },
          403
        ),
      };
    }
  }

  return {
    ok: true,
    actorEmail: deviceAuth.context.email,
    context: deviceAuth.context,
  };
}

function parseIso8601Duration(iso: string): { formatted: string; seconds: number } {
  const m = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return { formatted: '', seconds: 0 };
  const h = Number(m[1] || 0);
  const min = Number(m[2] || 0);
  const sec = Number(m[3] || 0);
  const total = h * 3600 + min * 60 + sec;
  const formatted =
    h > 0
      ? `${h}:${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
      : `${min}:${String(sec).padStart(2, '0')}`;
  return { formatted, seconds: total };
}

export async function handleApiRequest(request: Request, env: WorkerApiEnv = {}): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'access-control-allow-methods': 'GET,POST,DELETE,OPTIONS',
        'access-control-allow-headers':
          'content-type,authorization,x-engi-proof-version,x-engi-session-id,x-engi-timestamp,x-engi-nonce,x-engi-signature',
      },
    });
  }

  // 1. Public Service Health Check (never exposes secrets, user data, or allowlist)
  if (pathname === '/api/health' && method === 'GET') {
    const ytKey = (env.YOUTUBE_API_KEY || '').trim();
    const licenceCodes = (env.ENGI_LICENCE_SECRET || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const cfg = inspectDeviceEnforcementConfig(env);

    return jsonResponse(
      {
        ok: cfg.valid,
        status: cfg.valid ? 'healthy' : 'misconfigured',
        configValid: cfg.valid,
        ...(cfg.valid ? {} : { configError: cfg.error }),
        service: 'engi-premium-api',
        version: '5.1.0',
        mode: 'ai_free_deterministic',
        aiEnabled: false,
        authRequired: true,
        kvConfigured: Boolean(env.APPROVED_STUDENTS_KV),
        deviceObjectConfigured: Boolean(env.STUDENT_DEVICE_DO),
        r2Configured: Boolean(env.PRIVATE_RESOURCES_R2),
        deviceEnforcementMode: cfg.mode,
        requireEnrollmentCode: cfg.requireEnrollmentCode,
        requireAdminDevice: cfg.requireAdminDevice,
        adminBootstrapEnabled: inspectAdminBootstrapConfig(env).enabled,
        environment: env.NODE_ENV || 'production',
        youtubeSyncConfigured: Boolean(ytKey && ytKey !== 'MY_YOUTUBE_API_KEY'),
        licenceVerificationConfigured: licenceCodes.length > 0,
        timestamp: new Date().toISOString(),
      },
      cfg.valid ? 200 : 503
    );
  }

  // 2. Session & Device-State Verification Endpoint (Authoritative Gate for Frontend)
  if ((pathname === '/api/auth/session' || pathname === '/api/auth/verify') && (method === 'GET' || method === 'POST')) {
    const cfg = inspectDeviceEnforcementConfig(env);
    if (!cfg.valid) {
      return misconfiguredResponse(cfg.error || '');
    }

    const auth = await authenticateApprovedRequest(request, env);
    if (!auth.ok) {
      return auth.response;
    }

    const enforcementMode = cfg.mode;
    const requireEnrollmentCode = cfg.requireEnrollmentCode;
    const requireAdminDevice = cfg.requireAdminDevice;
    const shouldCheckDevice = enforcementMode !== 'off' || (requireAdminDevice && auth.context.isAdmin);
    let deviceSummary: PublicDeviceSummary | null = null;

    if (env.STUDENT_DEVICE_DO && shouldCheckDevice) {
      const statusRes = await callDeviceDO<{ ok: boolean; summary?: PublicDeviceSummary; error?: string }>(
        env,
        auth.context.uid,
        '/status',
        { email: auth.context.email }
      );
      if (!statusRes.ok || !statusRes.data.ok || !statusRes.data.summary) {
        return deviceServiceUnavailableResponse(
          statusRes.ok ? statusRes.data.error : statusRes.error
        );
      }
      deviceSummary = statusRes.data.summary;
    }

    // Atomically promote any pre-login KV pending enrollment code into DO when possible
    const kv = env.APPROVED_STUDENTS_KV!;
    const pendingPreUidCode = await readPendingPreUidCode(kv, auth.context.email);
    if (pendingPreUidCode && env.STUDENT_DEVICE_DO && shouldCheckDevice) {
      const syncRes = await callDeviceDO<{
        ok: boolean;
        synced?: boolean;
        shouldDeleteKv?: boolean;
        summary?: PublicDeviceSummary;
      }>(env, auth.context.uid, '/admin/sync-pending-code', {
        email: auth.context.email,
        codeHash: pendingPreUidCode.codeHash,
        codeSalt: pendingPreUidCode.codeSalt,
        expiresAtMs: pendingPreUidCode.expiresAtMs,
        issuedAtMs: pendingPreUidCode.issuedAtMs ?? (Date.parse(pendingPreUidCode.issuedAt) || 0),
        actorEmail: pendingPreUidCode.issuedBy,
      });
      if (syncRes.ok && syncRes.data.ok) {
        if (syncRes.data.summary) deviceSummary = syncRes.data.summary;
        if (syncRes.data.shouldDeleteKv) {
          await kv.delete(`${PENDING_CODE_PREFIX}${auth.context.email}`);
        }
      }
    }

    // If a client sends device proof headers on /api/auth/session, verify them so mid-session checks catch revoked/replaced sessions!
    let proofVerified = false;
    const proof = extractProofHeaders(request.headers);
    if (proof && env.STUDENT_DEVICE_DO && shouldCheckDevice && deviceSummary?.hasRegisteredDevice) {
      const pathAndQuery = `${url.pathname}${url.search}`;
      const hashResult = await computeRequestBodyHash(request);
      if (!hashResult.ok) {
        return hashResult.response;
      }
      const verifyRes = await callDeviceDO<{
        ok: boolean;
        code?: string;
        error?: string;
        summary?: PublicDeviceSummary;
      }>(env, auth.context.uid, '/verify-proof', {
        email: auth.context.email,
        method,
        pathAndQuery,
        bodyHashHex: hashResult.hash,
        proof,
      });
      if (!verifyRes.ok) {
        return deviceServiceUnavailableResponse(verifyRes.error);
      }
      if (!verifyRes.data.ok) {
        return jsonResponse(
          {
            ok: false,
            code: verifyRes.data.code || 'DEVICE_PROOF_INVALID',
            error: verifyRes.data.error || 'Device verification failed.',
            registeredDeviceLabel: verifyRes.data.summary?.deviceLabel ?? deviceSummary.deviceLabel,
            lastActiveAt: verifyRes.data.summary?.lastActiveAt ?? deviceSummary.lastActiveAt,
          },
          verifyRes.status
        );
      }
      proofVerified = true;
      if (verifyRes.data.summary) deviceSummary = verifyRes.data.summary;
    }

    const hasPendingEnrollmentCode = Boolean(
      deviceSummary?.hasPendingEnrollmentCode ||
        (pendingPreUidCode && pendingPreUidCode.expiresAtMs > Date.now() && !env.STUDENT_DEVICE_DO)
    );
    const adminAllowlistSet = parseAdminEmailSet(env);
    const bootstrapCfg = inspectAdminBootstrapConfig(env);
    const isAdminBootstrapEligible = Boolean(
      auth.context.isAdmin &&
        adminAllowlistSet.has(auth.context.email) &&
        !deviceSummary?.hasRegisteredDevice
    );

    return jsonResponse({
      ok: true,
      authenticated: true,
      emailVerified: true,
      approved: true,
      isAdmin: auth.context.isAdmin,
      isAdminBootstrapEligible,
      adminBootstrapEnabled: isAdminBootstrapEligible ? bootstrapCfg.enabled : false,
      adminBootstrapExpired: isAdminBootstrapEligible ? bootstrapCfg.expired : false,
      enforcementMode,
      requireEnrollmentCode,
      requireAdminDevice,
      hasPendingEnrollmentCode,
      deviceProofVerified: proofVerified,
      device: deviceSummary,
      user: {
        uid: auth.context.uid,
        email: auth.context.email,
        name: typeof auth.context.claims.name === 'string' ? auth.context.claims.name : undefined,
      },
      verifiedAt: new Date().toISOString(),
    });
  }

  // 3. Single-Device Registration & Session Management Endpoints
  if (pathname.startsWith('/api/device/')) {
    const cfg = inspectDeviceEnforcementConfig(env);
    if (!cfg.valid) {
      return misconfiguredResponse(cfg.error || '');
    }

    // 3a. Logout MUST verify full registered device proof + active session (when enforcement mode != 'off' OR admin device protection is active)
    if (pathname === '/api/device/logout' && method === 'POST') {
      let forceAdminDeviceCheck = false;
      if (cfg.mode === 'off') {
        const authOff = await authenticateApprovedRequest(request, env);
        if (!authOff.ok) return authOff.response;
        if (!authOff.context.isAdmin || !cfg.requireAdminDevice) {
          return jsonResponse({ ok: true });
        }
        forceAdminDeviceCheck = true;
      }

      const deviceAuth = await authenticateDeviceRequest(request, env, {
        forceEnforceDevice: forceAdminDeviceCheck,
      });
      if (!deviceAuth.ok) return deviceAuth.response;

      if (!env.STUDENT_DEVICE_DO) {
        return deviceServiceUnavailableResponse();
      }
      if (deviceAuth.context.deviceVerificationStatus !== 'verified') {
        return jsonResponse(
          {
            ok: false,
            code: 'DEVICE_NOT_REGISTERED',
            error: 'No registered device session is active to sign out.',
          },
          403
        );
      }

      const proofHeaders = extractProofHeaders(request.headers);
      const parsed = await readJsonBodySafe(request);
      if (!parsed.ok) return parsed.response;

      const bodySessionId =
        typeof parsed.data.sessionId === 'string' ? parsed.data.sessionId.trim() : '';
      if (!bodySessionId || bodySessionId.length < 16 || bodySessionId.length > 256) {
        return jsonResponse(
          {
            ok: false,
            code: 'SESSION_ID_REQUIRED',
            error: 'A valid active session identifier is required to sign out.',
          },
          400
        );
      }
      if (!proofHeaders?.sessionId || !timingSafeEqualString(bodySessionId, proofHeaders.sessionId)) {
        return jsonResponse(
          {
            ok: false,
            code: 'SESSION_ID_MISMATCH',
            error: 'Logout session identifier does not match the verified request session.',
          },
          403
        );
      }

      const res = await callDeviceDO(env, deviceAuth.context.uid, '/session/logout', {
        email: deviceAuth.context.email,
        sessionId: bodySessionId,
      });
      if (!res.ok) {
        return deviceServiceUnavailableResponse(res.error);
      }
      return jsonResponse(res.data, res.status);
    }

    const auth = await authenticateApprovedRequest(request, env);
    if (!auth.ok) {
      return auth.response;
    }

    if (!env.STUDENT_DEVICE_DO) {
      return deviceServiceUnavailableResponse(
        'Device registration service (Cloudflare Durable Objects) is not configured yet.'
      );
    }

    if (pathname === '/api/device/status' && method === 'GET') {
      const res = await callDeviceDO<{ ok: boolean; summary: PublicDeviceSummary }>(
        env,
        auth.context.uid,
        '/status',
        { email: auth.context.email }
      );
      if (!res.ok) {
        return deviceServiceUnavailableResponse(res.error);
      }
      return jsonResponse(
        {
          ...res.data,
          enforcementMode: cfg.mode,
          requireEnrollmentCode: cfg.requireEnrollmentCode,
        },
        res.status
      );
    }

    if (pathname === '/api/device/challenge' && method === 'POST') {
      const parsed = await readJsonBodySafe(request);
      if (!parsed.ok) return parsed.response;
      const purpose = parsed.data.purpose === 'session' ? 'session' : 'enroll';
      const res = await callDeviceDO(env, auth.context.uid, '/challenge', {
        email: auth.context.email,
        purpose,
      });
      if (!res.ok) {
        return deviceServiceUnavailableResponse(res.error);
      }
      return jsonResponse(res.data, res.status);
    }

    if (pathname === '/api/device/enroll' && method === 'POST') {
      const parsed = await readJsonBodySafe(request);
      if (!parsed.ok) return parsed.response;

      // Optional controlled one-time administrator first-device bootstrap
      const rawBootstrapSecret =
        typeof parsed.data.adminBootstrapSecret === 'string'
          ? parsed.data.adminBootstrapSecret.trim()
          : '';
      let bootstrapAuthorized = false;
      let bootstrapAttemptCounted = false;
      if (rawBootstrapSecret) {
        const adminAllowlistSet = parseAdminEmailSet(env);
        if (!auth.context.isAdmin || !adminAllowlistSet.has(auth.context.email)) {
          return jsonResponse(
            {
              ok: false,
              code: 'ADMIN_REQUIRED',
              error: 'Administrator bootstrap authorization is restricted to allowlisted administrators.',
            },
            403
          );
        }
        const nowSeconds = env.tokenVerifierOptions?.nowSeconds ?? Math.floor(Date.now() / 1000);
        const nowMs = env.tokenVerifierOptions?.nowSeconds
          ? env.tokenVerifierOptions.nowSeconds * 1000
          : Date.now();
        const authTime =
          typeof auth.context.claims.auth_time === 'number' ? auth.context.claims.auth_time : 0;
        if (!authTime || nowSeconds - authTime > ADMIN_REAUTH_MAX_AGE_SECONDS) {
          return jsonResponse(
            {
              ok: false,
              code: 'REAUTH_REQUIRED',
              error:
                'For security, please sign in again or re-confirm your administrator password before bootstrapping your first device.',
            },
            403
          );
        }

        // Count attempt persistently inside the serialized Durable Object BEFORE comparing the secret
        // so concurrent or wrong-secret guesses cannot bypass the 5-per-15-minute lockout.
        const attemptRes = await callDeviceDO<{
          ok: boolean;
          code?: string;
          error?: string;
          registeredDeviceLabel?: string | null;
          lastActiveAt?: string | null;
        }>(env, auth.context.uid, '/admin/consume-bootstrap-attempt', {
          email: auth.context.email,
        });
        if (!attemptRes.ok) {
          return deviceServiceUnavailableResponse(attemptRes.error);
        }
        if (!attemptRes.data.ok) {
          return jsonResponse(attemptRes.data, attemptRes.status);
        }
        bootstrapAttemptCounted = true;

        // Enforce explicit bootstrap expiry so secrets cannot remain valid indefinitely
        const bootstrapCfg = inspectAdminBootstrapConfig(env, nowMs);
        if (!bootstrapCfg.configured) {
          return jsonResponse(
            {
              ok: false,
              code: 'BOOTSTRAP_SECRET_INVALID',
              error: 'Administrator bootstrap secret is not enabled on this server.',
            },
            403
          );
        }
        if (bootstrapCfg.expired) {
          await callDeviceDO(env, auth.context.uid, '/admin/log-event', {
            email: auth.context.email,
            eventType: 'admin_bootstrap_expired',
            detail: 'Rejected administrator bootstrap attempt because bootstrap window is expired or missing expiry.',
          });
          return jsonResponse(
            {
              ok: false,
              code: 'BOOTSTRAP_EXPIRED',
              error:
                'Administrator bootstrap authorization has expired or is missing an expiry timestamp (ADMIN_BOOTSTRAP_EXPIRES_AT).',
            },
            403
          );
        }

        const configuredSecret = (env.ADMIN_BOOTSTRAP_SECRET || '').trim();
        if (!configuredSecret || !timingSafeEqualString(rawBootstrapSecret, configuredSecret)) {
          await callDeviceDO(env, auth.context.uid, '/admin/log-event', {
            email: auth.context.email,
            eventType: 'admin_bootstrap_failed',
            detail: 'Rejected administrator bootstrap attempt with invalid secret.',
          });
          return jsonResponse(
            {
              ok: false,
              code: 'BOOTSTRAP_SECRET_INVALID',
              error: 'Administrator bootstrap secret is invalid.',
            },
            403
          );
        }
        bootstrapAuthorized = true;
      }

      const kv = env.APPROVED_STUDENTS_KV!;
      const pendingPreUidCode = await readPendingPreUidCode(kv, auth.context.email);

      const res = await callDeviceDO<{
        ok: boolean;
        consumedExternalCode?: boolean;
        [key: string]: unknown;
      }>(env, auth.context.uid, '/enroll', {
        email: auth.context.email,
        challengeNonce: parsed.data.challengeNonce,
        signature: parsed.data.signature,
        publicKeyJwk: parsed.data.publicKeyJwk,
        deviceLabel: parsed.data.deviceLabel,
        enrollmentCode: parsed.data.enrollmentCode,
        requireEnrollmentCode: cfg.requireEnrollmentCode,
        bootstrapAuthorized,
        bootstrapAttemptCounted,
        externalPendingCodeHash: pendingPreUidCode?.codeHash ?? null,
        externalPendingCodeSalt: pendingPreUidCode?.codeSalt ?? null,
        externalPendingCodeExpiresAt: pendingPreUidCode?.expiresAtMs ?? null,
        externalPendingCodeIssuedAt:
          pendingPreUidCode?.issuedAtMs ??
          (pendingPreUidCode?.issuedAt ? Date.parse(pendingPreUidCode.issuedAt) || 0 : 0),
      });
      if (!res.ok) {
        return deviceServiceUnavailableResponse(res.error);
      }

      if (res.data.ok && res.data.consumedExternalCode) {
        await kv.delete(`${PENDING_CODE_PREFIX}${auth.context.email}`);
      }

      return jsonResponse(res.data, res.status);
    }

    if (pathname === '/api/device/session' && method === 'POST') {
      const parsed = await readJsonBodySafe(request);
      if (!parsed.ok) return parsed.response;

      const res = await callDeviceDO(env, auth.context.uid, '/session/create', {
        email: auth.context.email,
        challengeNonce: parsed.data.challengeNonce,
        signature: parsed.data.signature,
        publicKeyThumbprint: parsed.data.publicKeyThumbprint,
        deviceLabel: parsed.data.deviceLabel,
      });
      if (!res.ok) {
        return deviceServiceUnavailableResponse(res.error);
      }
      return jsonResponse(res.data, res.status);
    }

    return jsonResponse({ ok: false, error: 'Device endpoint not found.' }, 404);
  }

  // 4. Administrator Allowlist & Device Management Endpoints (strictly Firebase-verified RBAC)
  if (pathname === '/api/admin/allowlist') {
    // ALL allowlist mutations (adding new students, bulk approval, restoring revoked, revoking, purging)
    // require recent Firebase authentication (within 15 minutes).
    const adminAuth = await authenticateAdminRequest(request, env, {
      requireRecentAuth: method === 'POST' || method === 'DELETE',
    });
    if (!adminAuth.ok) {
      return adminAuth.response;
    }
    const kv = env.APPROVED_STUDENTS_KV!;

    if (method === 'GET') {
      const query = (url.searchParams.get('q') || '').trim().toLowerCase();
      const entries: Array<ApprovedEmailRecord & { disabled?: boolean }> = [];

      if (kv.list) {
        let cursor: string | undefined = undefined;
        do {
          const page = await kv.list({ prefix: APPROVED_KEY_PREFIX, cursor, limit: 500 });
          for (const key of page.keys) {
            const email = key.name.slice(APPROVED_KEY_PREFIX.length);
            const rec = await readApprovalRecord(kv, email);
            if (!rec) continue;
            if (query) {
              const emailMatches = email.toLowerCase().includes(query);
              const nameMatches = Boolean(rec.fullName && rec.fullName.toLowerCase().includes(query));
              if (!emailMatches && !nameMatches) {
                continue;
              }
            }
            const disabled = Boolean(await kv.get(`${DISABLED_EMAIL_PREFIX}${email}`));
            entries.push({ ...rec, disabled });
          }
          cursor = page.list_complete ? undefined : page.cursor;
        } while (cursor);
      }

      entries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      return jsonResponse({
        ok: true,
        total: entries.length,
        entries,
      });
    }

    if (method === 'POST') {
      const parsed = await readJsonBodySafe(request);
      if (!parsed.ok) return parsed.response;
      const body = parsed.data;

      const candidateList: string[] = [];
      if (typeof body.email === 'string') {
        candidateList.push(body.email);
      }
      if (Array.isArray(body.emails)) {
        for (const item of body.emails) {
          if (typeof item === 'string') candidateList.push(item);
        }
      }

      const normalizedUnique = Array.from(
        new Set(candidateList.map((e) => normalizeEmail(e)).filter(Boolean))
      );

      if (normalizedUnique.length === 0) {
        return jsonResponse({ ok: false, error: 'Provide at least one valid email address.' }, 400);
      }

      const invalidEmails = normalizedUnique.filter((e) => !isValidEmailFormat(e));
      if (invalidEmails.length > 0) {
        return jsonResponse(
          {
            ok: false,
            error: `Invalid email address format: ${invalidEmails.slice(0, 3).join(', ')}`,
          },
          400
        );
      }

      const now = new Date().toISOString();
      const fullName =
        typeof body.fullName === 'string' && body.fullName.trim().length > 0
          ? body.fullName.trim().slice(0, 120)
          : undefined;
      const note =
        typeof body.note === 'string' && body.note.trim().length > 0
          ? body.note.trim().slice(0, 240)
          : undefined;

      const updatedRecords: ApprovedEmailRecord[] = [];
      const existingMap = new Map<string, ApprovedEmailRecord | null>();
      for (const email of normalizedUnique) {
        const existing = await readApprovalRecord(kv, email);
        existingMap.set(email, existing);
      }

      for (const email of normalizedUnique) {
        const existing = existingMap.get(email) ?? null;
        const record: ApprovedEmailRecord = {
          email,
          status: 'approved',
          fullName: fullName ?? existing?.fullName,
          note: note ?? existing?.note,
          addedBy: existing?.addedBy || adminAuth.actorEmail,
          addedAt: existing?.addedAt || now,
          updatedAt: now,
        };
        await kv.put(`${APPROVED_KEY_PREFIX}${email}`, JSON.stringify(record));
        await kv.delete(`${DISABLED_EMAIL_PREFIX}${email}`);
        updatedRecords.push(record);
      }

      return jsonResponse({
        ok: true,
        count: updatedRecords.length,
        entries: updatedRecords,
      });
    }

    if (method === 'DELETE') {
      let body: Record<string, unknown> = {};
      if (request.headers.get('content-type')?.includes('application/json')) {
        const parsed = await readJsonBodySafe(request);
        if (!parsed.ok) return parsed.response;
        body = parsed.data;
      }

      const rawEmail =
        typeof body.email === 'string'
          ? body.email
          : url.searchParams.get('email') || '';
      const email = normalizeEmail(rawEmail);
      const purge = body.purge === true || url.searchParams.get('purge') === '1';

      if (!email || !isValidEmailFormat(email)) {
        return jsonResponse({ ok: false, error: 'A valid email address is required.' }, 400);
      }

      if (email === adminAuth.context.email) {
        return jsonResponse(
          {
            ok: false,
            error: 'Administrators cannot revoke their own active admin email from this console.',
          },
          400
        );
      }

      // Immediately revoke/purge access in KV FIRST so access is cut off right away
      if (purge) {
        await kv.delete(`${APPROVED_KEY_PREFIX}${email}`);
        await kv.delete(`${DISABLED_EMAIL_PREFIX}${email}`);
        await kv.delete(`${PENDING_CODE_PREFIX}${email}`);
      } else {
        const existing = await readApprovalRecord(kv, email);
        const now = new Date().toISOString();
        const revokedRecord: ApprovedEmailRecord = {
          email,
          status: 'revoked',
          fullName: existing?.fullName,
          note: existing?.note,
          addedBy: existing?.addedBy || adminAuth.actorEmail,
          addedAt: existing?.addedAt || now,
          updatedAt: now,
          revokedBy: adminAuth.actorEmail,
          revokedAt: now,
        };
        await kv.put(`${APPROVED_KEY_PREFIX}${email}`, JSON.stringify(revokedRecord));
      }

      // Also revoke active device sessions; fail loudly with 503 if DO revocation fails
      const mappedUid = await kv.get(`${UID_BY_EMAIL_PREFIX}${email}`);
      if (mappedUid && env.STUDENT_DEVICE_DO) {
        const revRes = await callDeviceDO<{ ok: boolean }>(env, mappedUid, '/admin/revoke-sessions', {
          email,
          actorEmail: adminAuth.actorEmail,
        });
        if (!revRes.ok || !revRes.data.ok) {
          return deviceServiceUnavailableResponse(
            'Access status was updated, but revoking the active device session failed. Please retry.'
          );
        }
      }

      if (purge) {
        return jsonResponse({ ok: true, email, action: 'purged' });
      }
      const revokedEntry = await readApprovalRecord(kv, email);
      return jsonResponse({ ok: true, email, action: 'revoked', entry: revokedEntry });
    }

    return jsonResponse({ ok: false, error: 'Method not allowed.' }, 405);
  }

  if (pathname === '/api/admin/users/status' && method === 'POST') {
    const adminAuth = await authenticateAdminRequest(request, env, { requireRecentAuth: true });
    if (!adminAuth.ok) {
      return adminAuth.response;
    }
    const kv = env.APPROVED_STUDENTS_KV!;

    const parsed = await readJsonBodySafe(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const email = typeof body.email === 'string' ? normalizeEmail(body.email) : '';
    if (!email || !isValidEmailFormat(email)) {
      return jsonResponse({ ok: false, error: 'A valid email address is required.' }, 400);
    }
    if (email === adminAuth.context.email) {
      return jsonResponse({ ok: false, error: 'You cannot disable your own administrator account.' }, 400);
    }

    const disabled = body.disabled === true;
    if (disabled) {
      await kv.put(`${DISABLED_EMAIL_PREFIX}${email}`, new Date().toISOString());
      const mappedUid = await kv.get(`${UID_BY_EMAIL_PREFIX}${email}`);
      if (mappedUid && env.STUDENT_DEVICE_DO) {
        const revRes = await callDeviceDO<{ ok: boolean }>(env, mappedUid, '/admin/revoke-sessions', {
          email,
          actorEmail: adminAuth.actorEmail,
        });
        if (!revRes.ok || !revRes.data.ok) {
          return deviceServiceUnavailableResponse(
            'Account was disabled, but revoking active device sessions failed. Please retry.'
          );
        }
      }
    } else {
      await kv.delete(`${DISABLED_EMAIL_PREFIX}${email}`);
    }
    return jsonResponse({ ok: true, email, disabled });
  }

  // 4b. Administrator Device Management Endpoints
  if (pathname === '/api/admin/devices' && method === 'GET') {
    const adminAuth = await authenticateAdminRequest(request, env);
    if (!adminAuth.ok) return adminAuth.response;
    const kv = env.APPROVED_STUDENTS_KV!;
    const query = (url.searchParams.get('q') || '').trim().toLowerCase();
    const filter = (url.searchParams.get('filter') || 'all').trim().toLowerCase();

    const rows: Array<{
      email: string;
      fullName?: string;
      note?: string;
      status: 'approved' | 'revoked';
      disabled: boolean;
      uid: string | null;
      device: PublicDeviceSummary | null;
      hasPendingEnrollmentCode: boolean;
      enrollmentCodeExpiresAt: string | null;
    }> = [];

    if (kv.list) {
      let cursor: string | undefined = undefined;
      do {
        const page = await kv.list({ prefix: APPROVED_KEY_PREFIX, cursor, limit: 500 });
        for (const key of page.keys) {
          const email = key.name.slice(APPROVED_KEY_PREFIX.length);
          const rec = await readApprovalRecord(kv, email);
          if (!rec) continue;
          if (query) {
            const matchesEmail = email.toLowerCase().includes(query);
            const matchesName = Boolean(rec.fullName && rec.fullName.toLowerCase().includes(query));
            const matchesNote = Boolean(rec.note && rec.note.toLowerCase().includes(query));
            if (!matchesEmail && !matchesName && !matchesNote) continue;
          }
          const [disabledRaw, uidRaw, pendingPreUid] = await Promise.all([
            kv.get(`${DISABLED_EMAIL_PREFIX}${email}`),
            kv.get(`${UID_BY_EMAIL_PREFIX}${email}`),
            readPendingPreUidCode(kv, email),
          ]);

          let deviceSummary: PublicDeviceSummary | null = null;
          let deviceServiceError = false;
          if (uidRaw && env.STUDENT_DEVICE_DO) {
            const statusRes = await callDeviceDO<{ ok: boolean; summary?: PublicDeviceSummary }>(
              env,
              uidRaw,
              '/status',
              { email }
            );
            if (statusRes.ok && statusRes.data.ok && statusRes.data.summary) {
              deviceSummary = statusRes.data.summary;
            } else {
              deviceServiceError = true;
            }
          }

          const hasPendingPre = Boolean(pendingPreUid && pendingPreUid.expiresAtMs > Date.now());
          const hasPendingCode = Boolean(deviceSummary?.hasPendingEnrollmentCode || hasPendingPre);
          const codeExpiry =
            deviceSummary?.enrollmentCodeExpiresAt ||
            (hasPendingPre && pendingPreUid ? new Date(pendingPreUid.expiresAtMs).toISOString() : null);

          if (filter === 'registered' && !deviceSummary?.hasRegisteredDevice) continue;
          if (filter === 'unregistered' && (deviceSummary?.hasRegisteredDevice || deviceServiceError)) continue;
          if (filter === 'pending_code' && !hasPendingCode) continue;

          rows.push({
            email,
            fullName: rec.fullName,
            note: rec.note,
            status: rec.status,
            disabled: Boolean(disabledRaw),
            uid: uidRaw || null,
            device: deviceSummary,
            hasPendingEnrollmentCode: hasPendingCode,
            enrollmentCodeExpiresAt: codeExpiry,
          });
        }
        cursor = page.list_complete ? undefined : page.cursor;
      } while (cursor);
    }

    rows.sort((a, b) => a.email.localeCompare(b.email));
    const devicesCfg = inspectDeviceEnforcementConfig(env);
    return jsonResponse({
      ok: true,
      enforcementMode: devicesCfg.mode,
      requireEnrollmentCode: devicesCfg.requireEnrollmentCode,
      requireAdminDevice: devicesCfg.requireAdminDevice,
      total: rows.length,
      entries: rows,
    });
  }

  if (pathname === '/api/admin/devices/audit' && method === 'GET') {
    const adminAuth = await authenticateAdminRequest(request, env);
    if (!adminAuth.ok) return adminAuth.response;
    const kv = env.APPROVED_STUDENTS_KV!;
    const email = normalizeEmail(url.searchParams.get('email') || '');
    if (!email || !isValidEmailFormat(email)) {
      return jsonResponse({ ok: false, error: 'A valid student email is required.' }, 400);
    }
    const uid = await kv.get(`${UID_BY_EMAIL_PREFIX}${email}`);
    if (!uid || !env.STUDENT_DEVICE_DO) {
      return jsonResponse({ ok: true, email, uid: uid || null, auditLog: [] as DeviceAuditEntry[] });
    }
    const res = await callDeviceDO<{ ok: boolean; auditLog?: DeviceAuditEntry[]; error?: string }>(
      env,
      uid,
      '/status',
      { email }
    );
    if (!res.ok || !res.data.ok) {
      return deviceServiceUnavailableResponse(res.ok ? res.data.error : res.error);
    }
    return jsonResponse({
      ok: true,
      email,
      uid,
      auditLog: res.data.auditLog ?? [],
    });
  }

  if (pathname === '/api/admin/devices/issue-code' && method === 'POST') {
    const adminAuth = await authenticateAdminRequest(request, env, { requireRecentAuth: true });
    if (!adminAuth.ok) return adminAuth.response;
    const kv = env.APPROVED_STUDENTS_KV!;

    const parsed = await readJsonBodySafe(request);
    if (!parsed.ok) return parsed.response;
    const email = typeof parsed.data.email === 'string' ? normalizeEmail(parsed.data.email) : '';
    if (!email || !isValidEmailFormat(email)) {
      return jsonResponse({ ok: false, error: 'A valid student email address is required.' }, 400);
    }

    const approval = await readApprovalRecord(kv, email);
    if (!approval || approval.status !== 'approved') {
      return jsonResponse(
        { ok: false, error: 'Student email must be approved before issuing a device enrollment code.' },
        400
      );
    }

    const nowMs = Date.now();
    const expiresInHoursRaw = Number(parsed.data.expiresInHours ?? 168); // default 7 days
    const expiresInHours = Math.min(720, Math.max(1, Number.isFinite(expiresInHoursRaw) ? expiresInHoursRaw : 168));
    const expiresAtMs = nowMs + expiresInHours * 60 * 60 * 1000;

    // Generate cryptographically random single-use code & salt; NEVER store plaintext or log it!
    const plaintextCode = generateEnrollmentCode();
    const codeSalt = generateSecureNonce(16);
    const codeHash = await hashEnrollmentCode(plaintextCode, codeSalt);

    const mappedUid = await kv.get(`${UID_BY_EMAIL_PREFIX}${email}`);
    if (mappedUid && env.STUDENT_DEVICE_DO) {
      const res = await callDeviceDO<{ ok: boolean; code?: string; error?: string; summary?: PublicDeviceSummary }>(
        env,
        mappedUid,
        '/admin/issue-code',
        {
          email,
          codeHash,
          codeSalt,
          expiresAtMs,
          issuedAtMs: nowMs,
          actorEmail: adminAuth.actorEmail,
        }
      );
      if (!res.ok) {
        return deviceServiceUnavailableResponse(res.error);
      }
      if (!res.data.ok) {
        return jsonResponse(
          { ok: false, code: res.data.code || 'ISSUE_CODE_FAILED', error: res.data.error || 'Unable to store enrollment code hash.' },
          res.status
        );
      }
      await kv.delete(`${PENDING_CODE_PREFIX}${email}`);
      return jsonResponse({
        ok: true,
        email,
        enrollmentCode: plaintextCode,
        expiresAt: new Date(expiresAtMs).toISOString(),
        storedIn: 'durable_object',
        device: res.data.summary ?? null,
      });
    }

    const preUidRecord: PendingPreUidCodeRecord = {
      email,
      codeHash,
      codeSalt,
      expiresAtMs,
      issuedBy: adminAuth.actorEmail,
      issuedAt: new Date(nowMs).toISOString(),
      issuedAtMs: nowMs,
    };
    await kv.put(`${PENDING_CODE_PREFIX}${email}`, JSON.stringify(preUidRecord));
    return jsonResponse({
      ok: true,
      email,
      enrollmentCode: plaintextCode,
      expiresAt: new Date(expiresAtMs).toISOString(),
      storedIn: 'pending_pre_login_kv',
      note: 'This student has not signed in yet. The code will sync automatically on their first sign-in; asking them to sign in once first makes delivery strongly consistent.',
      device: null,
    });
  }

  if (pathname === '/api/admin/devices/reset' && method === 'POST') {
    const adminAuth = await authenticateAdminRequest(request, env, { requireRecentAuth: true });
    if (!adminAuth.ok) return adminAuth.response;
    const kv = env.APPROVED_STUDENTS_KV!;

    const parsed = await readJsonBodySafe(request);
    if (!parsed.ok) return parsed.response;
    const email = typeof parsed.data.email === 'string' ? normalizeEmail(parsed.data.email) : '';
    const reason = typeof parsed.data.reason === 'string' ? parsed.data.reason : 'Administrator device reset';
    if (!email || !isValidEmailFormat(email)) {
      return jsonResponse({ ok: false, error: 'A valid student email address is required.' }, 400);
    }

    await kv.delete(`${PENDING_CODE_PREFIX}${email}`);
    const mappedUid = await kv.get(`${UID_BY_EMAIL_PREFIX}${email}`);
    if (!mappedUid || !env.STUDENT_DEVICE_DO) {
      return jsonResponse({
        ok: true,
        email,
        message: 'No registered device existed yet. Any pending enrollment codes have been cleared.',
        device: null,
      });
    }

    const res = await callDeviceDO<{ ok: boolean; error?: string; summary?: PublicDeviceSummary }>(
      env,
      mappedUid,
      '/admin/reset-device',
      {
        email,
        actorEmail: adminAuth.actorEmail,
        reason,
      }
    );
    if (!res.ok) {
      return deviceServiceUnavailableResponse(res.error);
    }
    if (!res.data.ok) {
      return jsonResponse({ ok: false, error: res.data.error || 'Unable to reset student device right now.' }, res.status);
    }
    return jsonResponse({
      ok: true,
      email,
      message: `Registered device reset for ${email}. Existing sessions and activation codes were invalidated while course approval was preserved.`,
      device: res.data.summary ?? null,
    });
  }

  if (pathname === '/api/admin/devices/revoke-sessions' && method === 'POST') {
    const adminAuth = await authenticateAdminRequest(request, env, { requireRecentAuth: true });
    if (!adminAuth.ok) return adminAuth.response;
    const kv = env.APPROVED_STUDENTS_KV!;

    const parsed = await readJsonBodySafe(request);
    if (!parsed.ok) return parsed.response;
    const email = typeof parsed.data.email === 'string' ? normalizeEmail(parsed.data.email) : '';
    if (!email || !isValidEmailFormat(email)) {
      return jsonResponse({ ok: false, error: 'A valid student email address is required.' }, 400);
    }

    const mappedUid = await kv.get(`${UID_BY_EMAIL_PREFIX}${email}`);
    if (!mappedUid || !env.STUDENT_DEVICE_DO) {
      return jsonResponse({ ok: true, email, message: 'No active sessions found for this student.', device: null });
    }

    const res = await callDeviceDO<{ ok: boolean; error?: string; summary?: PublicDeviceSummary }>(
      env,
      mappedUid,
      '/admin/revoke-sessions',
      {
        email,
        actorEmail: adminAuth.actorEmail,
      }
    );
    if (!res.ok) {
      return deviceServiceUnavailableResponse(res.error);
    }
    if (!res.data.ok) {
      return jsonResponse({ ok: false, error: res.data.error || 'Unable to revoke active sessions right now.' }, res.status);
    }
    return jsonResponse({
      ok: true,
      email,
      message: `All active sessions revoked for ${email}.`,
      device: res.data.summary ?? null,
    });
  }

  // 5. All Protected Course Content, Resource, Licence & YouTube Endpoints require
  //    verified Firebase JWT + KV approval + Device proof / active session (per enforcement mode)
  const deviceAuth = await authenticateDeviceRequest(request, env);
  if (!deviceAuth.ok) {
    return deviceAuth.response;
  }

  // 5a. Protected Dashboard & Course Content Bootstrap
  if (pathname === '/api/course/bootstrap' && method === 'GET') {
    return jsonResponse({
      ok: true,
      user: {
        uid: deviceAuth.context.uid,
        email: deviceAuth.context.email,
        isAdmin: deviceAuth.context.isAdmin,
      },
      deviceVerificationStatus: deviceAuth.context.deviceVerificationStatus,
      enforcementMode: deviceAuth.context.enforcementMode,
      curriculum: {
        totalLessons: 34,
        totalModules: 6,
        mockExamIds: ['mock-1', 'mock-2', 'mock-3'],
        termTestIds: ['term-core', 'term-reading', 'term-writing'],
      },
      resources: PRIVATE_RESOURCE_CATALOG,
      issuedAt: new Date().toISOString(),
    });
  }

  // 5b. Full Authenticated Course Bundle (in-memory hydration only; never cached by SW)
  if (pathname === '/api/course/bundle' && method === 'GET') {
    return jsonResponse({
      ok: true,
      bundle: getProtectedCourseBundle(),
    });
  }

  // 5c. Individual Protected Content Endpoints
  if (pathname === '/api/course/lessons' && method === 'GET') {
    return jsonResponse({
      ok: true,
      lessons: getProtectedLessonsSummary(),
    });
  }

  if (pathname.startsWith('/api/course/lessons/') && method === 'GET') {
    const idSegment = pathname.slice('/api/course/lessons/'.length);
    const lessonId = Number(idSegment);
    if (!Number.isInteger(lessonId) || lessonId < 1 || lessonId > 34) {
      return jsonResponse({ ok: false, error: 'Lesson not found.' }, 404);
    }
    const lesson = getProtectedLessonById(lessonId);
    if (!lesson) {
      return jsonResponse({ ok: false, error: 'Lesson not found.' }, 404);
    }
    return jsonResponse({
      ok: true,
      lessonId,
      uid: deviceAuth.context.uid,
      authorized: true,
      lesson,
      verifiedAt: new Date().toISOString(),
    });
  }

  if (pathname === '/api/course/question-banks' && method === 'GET') {
    const bundle = getProtectedCourseBundle();
    return jsonResponse({ ok: true, questionBanks: bundle.questionBanks });
  }

  if (pathname === '/api/course/mocks' && method === 'GET') {
    const bundle = getProtectedCourseBundle();
    return jsonResponse({ ok: true, mocks: bundle.mocks, termTests: bundle.termTests });
  }

  if (pathname.startsWith('/api/course/mocks/') && method === 'GET') {
    const idSegment = pathname.slice('/api/course/mocks/'.length);
    const found = getProtectedMockOrTermById(idSegment);
    if (!found) {
      return jsonResponse({ ok: false, error: 'Assessment not found.' }, 404);
    }
    return jsonResponse({ ok: true, ...found });
  }

  if (pathname === '/api/course/vocabulary' && method === 'GET') {
    const bundle = getProtectedCourseBundle();
    return jsonResponse({ ok: true, vocabulary: bundle.vocabulary });
  }

  if (pathname === '/api/course/knowledge-base' && method === 'GET') {
    const bundle = getProtectedCourseBundle();
    return jsonResponse({ ok: true, articles: bundle.knowledgeBaseArticles });
  }

  if (pathname === '/api/course/reference-library' && method === 'GET') {
    const bundle = getProtectedCourseBundle();
    return jsonResponse({ ok: true, writingReferences: bundle.writingReferences });
  }

  // 5d. Private Resources Catalog
  if (pathname === '/api/resources' && method === 'GET') {
    return jsonResponse({
      ok: true,
      resources: PRIVATE_RESOURCE_CATALOG,
    });
  }

  // 5e. Commercial Licence Verification (NO hardcoded demo/trial codes in production!)
  if (pathname === '/api/licence/verify' && method === 'POST') {
    const parsed = await readJsonBodySafe(request);
    if (!parsed.ok) return parsed.response;

    const code = typeof parsed.data.code === 'string' ? parsed.data.code.trim().toUpperCase() : '';
    if (!code || code.length > 64) {
      return jsonResponse({ valid: false, message: 'Please enter a valid access code.' }, 400);
    }

    const envCodes = (env.ENGI_LICENCE_SECRET || '')
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);

    if (envCodes.length === 0) {
      return jsonResponse(
        {
          valid: false,
          message:
            'Licence-code verification is not enabled on this deployment. Student course access is managed through administrator approval.',
        },
        503
      );
    }

    let matchedLicensed = false;
    for (const secretCode of envCodes) {
      if (timingSafeEqualString(code, secretCode)) {
        matchedLicensed = true;
      }
    }

    if (matchedLicensed) {
      return jsonResponse({
        valid: true,
        mode: 'licensed',
        planName: 'Engi Premium — Verified Licence',
        expiresAt: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString(),
        message: 'Access code verified via server licence service.',
      });
    }

    return jsonResponse(
      {
        valid: false,
        message: 'Unrecognised licence code. Please contact your course administrator.',
      },
      401
    );
  }

  // 5f. Protected YouTube Playlist Metadata Sync
  if (pathname === '/api/youtube/playlist' && method === 'GET') {
    const rawId = (url.searchParams.get('playlistId') || 'PLTklZZXwyuiI').trim();
    const playlistId = /^[A-Za-z0-9_-]{8,64}$/.test(rawId) ? rawId : 'PLTklZZXwyuiI';
    const forceRefresh = url.searchParams.get('refresh') === '1';

    const cached = youtubePlaylistCache.get(playlistId);
    if (!forceRefresh && cached && Date.now() - cached.fetchedAt < YT_CACHE_TTL_MS) {
      return jsonResponse(cached.payload);
    }

    const ytApiKey = (env.YOUTUBE_API_KEY || '').trim();
    const hasValidKey = Boolean(ytApiKey && ytApiKey !== 'MY_YOUTUBE_API_KEY');

    if (hasValidKey) {
      try {
        const items: Array<{
          videoId: string;
          playlistPosition: number;
          title: string;
          description: string;
          thumbnail: string;
          publishedAt: string | null;
          availability: 'public' | 'private' | 'unavailable';
        }> = [];
        let pageToken = '';
        let pageCount = 0;

        do {
          const ytUrl = new URL('https://www.googleapis.com/youtube/v3/playlistItems');
          ytUrl.searchParams.set('part', 'snippet,contentDetails,status');
          ytUrl.searchParams.set('playlistId', playlistId);
          ytUrl.searchParams.set('maxResults', '50');
          ytUrl.searchParams.set('key', ytApiKey);
          if (pageToken) ytUrl.searchParams.set('pageToken', pageToken);

          const resp = await fetch(ytUrl.toString());
          if (!resp.ok) {
            throw new Error(`YouTube playlistItems API returned ${resp.status}`);
          }
          const data = (await resp.json()) as {
            nextPageToken?: string;
            items?: Array<{
              snippet?: {
                position?: number;
                title?: string;
                description?: string;
                publishedAt?: string;
                thumbnails?: {
                  high?: { url?: string };
                  medium?: { url?: string };
                  default?: { url?: string };
                };
              };
              contentDetails?: { videoId?: string; videoPublishedAt?: string };
              status?: { privacyStatus?: string };
            }>;
          };

          for (const entry of data.items || []) {
            const vid = entry.contentDetails?.videoId;
            if (!vid) continue;
            const privacy = entry.status?.privacyStatus || 'public';
            const title = entry.snippet?.title || 'Unavailable video';
            const isPrivate = privacy === 'private' || title === 'Private video';
            const isDeleted = title === 'Deleted video';
            items.push({
              videoId: vid,
              playlistPosition: (entry.snippet?.position ?? items.length) + 1,
              title,
              description: (entry.snippet?.description || '').slice(0, 400),
              thumbnail:
                entry.snippet?.thumbnails?.high?.url ||
                entry.snippet?.thumbnails?.medium?.url ||
                `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
              publishedAt: entry.contentDetails?.videoPublishedAt || entry.snippet?.publishedAt || null,
              availability: isPrivate ? 'private' : isDeleted ? 'unavailable' : 'public',
            });
          }
          pageToken = data.nextPageToken || '';
          pageCount += 1;
        } while (pageToken && pageCount < 10);

        const detailMap = new Map<
          string,
          { duration: string; durationSeconds: number; embeddable: boolean }
        >();
        for (let i = 0; i < items.length; i += 50) {
          const ids = items
            .slice(i, i + 50)
            .map((it) => it.videoId)
            .join(',');
          const vUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
          vUrl.searchParams.set('part', 'contentDetails,status');
          vUrl.searchParams.set('id', ids);
          vUrl.searchParams.set('key', ytApiKey);
          const vResp = await fetch(vUrl.toString());
          if (vResp.ok) {
            const vData = (await vResp.json()) as {
              items?: Array<{
                id?: string;
                contentDetails?: { duration?: string };
                status?: { embeddable?: boolean };
              }>;
            };
            for (const v of vData.items || []) {
              if (!v.id) continue;
              const parsedDur = parseIso8601Duration(v.contentDetails?.duration || '');
              detailMap.set(v.id, {
                duration: parsedDur.formatted,
                durationSeconds: parsedDur.seconds,
                embeddable: v.status?.embeddable !== false,
              });
            }
          }
        }

        const enriched = items.map((it) => {
          const det = detailMap.get(it.videoId);
          return {
            ...it,
            url: `https://www.youtube.com/watch?v=${it.videoId}`,
            duration: det?.duration || '',
            durationSeconds: det?.durationSeconds || 0,
            embeddable: it.availability === 'public' ? det?.embeddable !== false : false,
          };
        });

        const payload = {
          playlistId,
          source: 'youtube_data_api_v3',
          apiKeyConfigured: true,
          fetchedAt: new Date().toISOString(),
          totalVideos: enriched.length,
          videos: enriched,
        };
        youtubePlaylistCache.set(playlistId, { fetchedAt: Date.now(), payload });
        return jsonResponse(payload);
      } catch (err) {
        return jsonResponse(
          {
            playlistId,
            source: 'youtube_data_api_v3_error',
            apiKeyConfigured: true,
            message:
              err instanceof Error
                ? err.message
                : 'Unable to sync playlist from YouTube Data API v3.',
          },
          502
        );
      }
    }

    return jsonResponse({
      playlistId,
      source: 'bundled_metadata_manifest',
      apiKeyConfigured: false,
      fetchedAt: new Date().toISOString(),
      message:
        'YOUTUBE_API_KEY is not configured in worker secrets. Engi Premium is using the bundled metadata-matched playlist manifest for PLTklZZXwyuiI.',
    });
  }

  return jsonResponse({ ok: false, error: 'API endpoint not found' }, 404);
}
