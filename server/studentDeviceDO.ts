import {
  buildCanonicalProofMessage,
  buildChallengeMessage,
  computePublicKeyThumbprint,
  DEVICE_CHALLENGE_TTL_MS,
  DEVICE_NONCE_TTL_MS,
  DEVICE_PROOF_MAX_SKEW_MS,
  DEVICE_PROOF_VERSION,
  generateSecureNonce,
  hashEnrollmentCode,
  isValidPublicJwkEC,
  sanitizeDeviceLabel,
  sanitizePublicJwk,
  timingSafeEqualHex,
  verifyEcdsaSignature,
  type ProofHeaderValues,
  type PublicJwkEC,
} from '../src/utils/deviceProof.ts';

export type DeviceStatus = 'active' | 'blocked' | 'reset';
export type EnrollmentState = 'pending' | 'registered' | 'reset';

export interface StudentDeviceStateRecord {
  uid: string;
  email: string;
  publicKeyJwk: PublicJwkEC | null;
  publicKeyThumbprint: string | null;
  deviceLabel: string | null;
  registeredAt: string | null;
  lastActiveAt: string | null;
  deviceStatus: DeviceStatus;
  enrollmentState: EnrollmentState;
  currentSessionId: string | null;
  sessionVersion: number;
  sessionCreatedAt: string | null;
  activationCodeHash: string | null;
  activationCodeSalt: string | null;
  activationCodeExpiresAt: number | null;
  activationCodeIssuedAt?: number | null;
  activationCodeUsedAt: string | null;
  activationCodeAttempts: number;
  activationCodeLockedUntil: number | null;
  lastConsumedExternalCodeHash?: string | null;
  adminBootstrapConsumedAt?: string | null;
  updatedAt: string;
}

export interface DeviceAuditEntry {
  id: number;
  eventType: string;
  actorEmail: string;
  deviceLabel: string | null;
  detail: string;
  createdAt: string;
}

export interface PublicDeviceSummary {
  uid: string;
  email: string;
  hasRegisteredDevice: boolean;
  deviceLabel: string | null;
  registeredAt: string | null;
  lastActiveAt: string | null;
  deviceStatus: DeviceStatus;
  enrollmentState: EnrollmentState;
  hasActiveSession: boolean;
  sessionVersion: number;
  sessionCreatedAt: string | null;
  hasPendingEnrollmentCode: boolean;
  enrollmentCodeExpiresAt: string | null;
  updatedAt: string;
}

export interface DurableObjectNamespaceLike {
  idFromName(name: string): { toString(): string };
  get(id: { toString(): string }): {
    fetch(request: Request): Promise<Response>;
  };
}

interface ChallengeRow {
  nonce: string;
  purpose: 'enroll' | 'session';
  expiresAt: number;
  consumed: boolean;
}

interface RateLimitRow {
  count: number;
  windowStart: number;
}

interface PersistenceBackend {
  getState(): StudentDeviceStateRecord | null;
  putState(state: StudentDeviceStateRecord): void;
  putChallenge(row: ChallengeRow): void;
  getChallenge(nonce: string): ChallengeRow | null;
  consumeChallenge(nonce: string): boolean;
  pruneChallenges(nowMs: number): void;
  clearAllChallenges(): void;
  hasOrInsertNonce(nonce: string, expiresAt: number, nowMs: number): boolean; // returns true if inserted (fresh), false if duplicate
  appendAudit(entry: Omit<DeviceAuditEntry, 'id'>): void;
  listAudit(limit?: number): DeviceAuditEntry[];
  checkAndBumpRateLimit(bucket: string, maxRequests: number, windowMs: number, nowMs: number): boolean;
}

function defaultState(uid: string, email: string, nowIso: string): StudentDeviceStateRecord {
  return {
    uid,
    email,
    publicKeyJwk: null,
    publicKeyThumbprint: null,
    deviceLabel: null,
    registeredAt: null,
    lastActiveAt: null,
    deviceStatus: 'reset',
    enrollmentState: 'pending',
    currentSessionId: null,
    sessionVersion: 0,
    sessionCreatedAt: null,
    activationCodeHash: null,
    activationCodeSalt: null,
    activationCodeExpiresAt: null,
    activationCodeIssuedAt: null,
    activationCodeUsedAt: null,
    activationCodeAttempts: 0,
    activationCodeLockedUntil: null,
    lastConsumedExternalCodeHash: null,
    adminBootstrapConsumedAt: null,
    updatedAt: nowIso,
  };
}

export function toPublicDeviceSummary(state: StudentDeviceStateRecord): PublicDeviceSummary {
  const nowMs = Date.now();
  const hasPendingCode = Boolean(
    state.activationCodeHash &&
      !state.activationCodeUsedAt &&
      state.activationCodeExpiresAt &&
      state.activationCodeExpiresAt > nowMs
  );
  return {
    uid: state.uid,
    email: state.email,
    hasRegisteredDevice: Boolean(state.publicKeyJwk && state.deviceStatus === 'active'),
    deviceLabel: state.deviceLabel,
    registeredAt: state.registeredAt,
    lastActiveAt: state.lastActiveAt,
    deviceStatus: state.deviceStatus,
    enrollmentState: state.enrollmentState,
    hasActiveSession: Boolean(state.currentSessionId && state.deviceStatus === 'active'),
    sessionVersion: state.sessionVersion,
    sessionCreatedAt: state.sessionCreatedAt,
    hasPendingEnrollmentCode: hasPendingCode,
    enrollmentCodeExpiresAt:
      hasPendingCode && state.activationCodeExpiresAt
        ? new Date(state.activationCodeExpiresAt).toISOString()
        : null,
    updatedAt: state.updatedAt,
  };
}

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

/**
 * Serialized, atomic per-student device/session state machine.
 * Used identically inside Cloudflare Durable Object (`StudentDeviceDO`) and
 * in local-dev/test adapters (`createInMemoryDeviceDONamespace`).
 */
export class StudentDeviceController {
  private readonly store: PersistenceBackend;
  private queue: Promise<void> = Promise.resolve();

  constructor(store: PersistenceBackend) {
    this.store = store;
  }

  private runSerialized<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.queue.then(fn, fn);
    this.queue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  private ensureState(uid: string, email: string): StudentDeviceStateRecord {
    const nowIso = new Date().toISOString();
    const existing = this.store.getState();
    if (!existing) {
      const created = defaultState(uid, email, nowIso);
      this.store.putState(created);
      return created;
    }
    if (email && existing.email !== email) {
      const updated = { ...existing, email, updatedAt: nowIso };
      this.store.putState(updated);
      return updated;
    }
    return existing;
  }

  async handle(request: Request): Promise<Response> {
    return this.runSerialized(async () => {
      const url = new URL(request.url);
      const action = url.pathname;
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();

      let body: Record<string, unknown> = {};
      if (request.method === 'POST') {
        try {
          body = (await request.json()) as Record<string, unknown>;
        } catch {
          return jsonRes({ ok: false, code: 'INVALID_BODY', error: 'Invalid JSON payload.' }, 400);
        }
      }

      const uid = typeof body.uid === 'string' ? body.uid.trim() : url.searchParams.get('uid') || '';
      const email =
        typeof body.email === 'string'
          ? body.email.trim().toLowerCase()
          : (url.searchParams.get('email') || '').trim().toLowerCase();

      if (action === '/status') {
        if (!uid) return jsonRes({ ok: false, error: 'UID required.' }, 400);
        const state = this.store.getState() ?? defaultState(uid, email, nowIso);
        return jsonRes({
          ok: true,
          summary: toPublicDeviceSummary(state),
          auditLog: this.store.listAudit(25),
        });
      }

      if (action === '/challenge') {
        if (!uid) return jsonRes({ ok: false, error: 'UID required.' }, 400);
        const purpose = body.purpose === 'session' ? 'session' : 'enroll';
        if (!this.store.checkAndBumpRateLimit(`challenge:${purpose}`, 30, 5 * 60 * 1000, nowMs)) {
          return jsonRes(
            { ok: false, code: 'RATE_LIMITED', error: 'Too many device verification requests. Please wait a few minutes.' },
            429
          );
        }
        this.store.pruneChallenges(nowMs);
        const nonce = generateSecureNonce(24);
        const expiresAt = nowMs + DEVICE_CHALLENGE_TTL_MS;
        this.store.putChallenge({ nonce, purpose, expiresAt, consumed: false });
        return jsonRes({
          ok: true,
          nonce,
          purpose,
          expiresAt: new Date(expiresAt).toISOString(),
        });
      }

      if (action === '/enroll') {
        if (!uid || !email) {
          return jsonRes({ ok: false, code: 'INVALID_IDENTITY', error: 'Valid student identity required.' }, 400);
        }
        if (!this.store.checkAndBumpRateLimit('enroll', 10, 15 * 60 * 1000, nowMs)) {
          return jsonRes(
            { ok: false, code: 'RATE_LIMITED', error: 'Too many registration attempts. Please try again later.' },
            429
          );
        }

        const state = this.ensureState(uid, email);

        // Hard lock: if another device is already registered and active, NEVER overwrite automatically!
        if (state.publicKeyJwk && state.deviceStatus === 'active') {
          return jsonRes(
            {
              ok: false,
              code: 'DEVICE_ALREADY_REGISTERED',
              error: 'This account is already registered on another device.',
              registeredDeviceLabel: state.deviceLabel,
              lastActiveAt: state.lastActiveAt,
            },
            409
          );
        }

        const challengeNonce = typeof body.challengeNonce === 'string' ? body.challengeNonce.trim() : '';
        const signature = typeof body.signature === 'string' ? body.signature.trim() : '';
        const publicKeyJwk = body.publicKeyJwk;
        const deviceLabel = sanitizeDeviceLabel(typeof body.deviceLabel === 'string' ? body.deviceLabel : undefined);
        const requireCode = body.requireEnrollmentCode === true;
        const bootstrapAuthorized = body.bootstrapAuthorized === true;
        const rawCode = typeof body.enrollmentCode === 'string' ? body.enrollmentCode.trim() : '';
        const externalCodeHash = typeof body.externalPendingCodeHash === 'string' ? body.externalPendingCodeHash : null;
        const externalCodeSalt = typeof body.externalPendingCodeSalt === 'string' ? body.externalPendingCodeSalt : null;
        const externalCodeExpiresAt =
          typeof body.externalPendingCodeExpiresAt === 'number' ? body.externalPendingCodeExpiresAt : null;
        const externalCodeIssuedAt =
          typeof body.externalPendingCodeIssuedAt === 'number' ? body.externalPendingCodeIssuedAt : 0;

        if (bootstrapAuthorized) {
          const alreadyCounted = body.bootstrapAttemptCounted === true;
          if (
            !alreadyCounted &&
            !this.store.checkAndBumpRateLimit('enroll:admin_bootstrap', 5, 15 * 60 * 1000, nowMs)
          ) {
            return jsonRes(
              { ok: false, code: 'RATE_LIMITED', error: 'Too many administrator bootstrap attempts. Please wait 15 minutes.' },
              429
            );
          }
          if (state.adminBootstrapConsumedAt) {
            return jsonRes(
              {
                ok: false,
                code: 'BOOTSTRAP_ALREADY_CONSUMED',
                error: 'Administrator first-device bootstrap was already used for this account state. Use a device reset or activation code.',
              },
              403
            );
          }
        }

        if (!isValidPublicJwkEC(publicKeyJwk)) {
          return jsonRes(
            { ok: false, code: 'INVALID_PUBLIC_KEY', error: 'Invalid browser device public key format.' },
            400
          );
        }

        const challenge = this.store.getChallenge(challengeNonce);
        if (!challenge || challenge.consumed || challenge.purpose !== 'enroll' || challenge.expiresAt < nowMs) {
          return jsonRes(
            { ok: false, code: 'CHALLENGE_INVALID', error: 'Registration challenge expired or already used. Please try again.' },
            400
          );
        }

        // Verify signature BEFORE consuming code or mutating state
        const cleanJwk = sanitizePublicJwk(publicKeyJwk);
        const thumbprint = await computePublicKeyThumbprint(cleanJwk);
        const challengeMessage = buildChallengeMessage({
          purpose: 'enroll',
          uid,
          nonce: challengeNonce,
          publicKeyThumbprint: thumbprint,
        });
        const sigValid = await verifyEcdsaSignature(cleanJwk, challengeMessage, signature);
        if (!sigValid) {
          return jsonRes(
            { ok: false, code: 'DEVICE_PROOF_INVALID', error: 'Device cryptographic verification failed.' },
            401
          );
        }

        // Check enrollment code lockout if applicable
        if (state.activationCodeLockedUntil && state.activationCodeLockedUntil > nowMs) {
          return jsonRes(
            {
              ok: false,
              code: 'RATE_LIMITED',
              error: 'Too many incorrect activation codes. Please wait 15 minutes before trying again.',
            },
            429
          );
        }

        // Determine authoritative pending code:
        // - Prefer active DO state (strongly consistent)
        // - Only consider external KV pre-UID code if it has NOT been consumed previously
        //   and is strictly newer than any DO code issuance timestamp.
        const externalIsUsable = Boolean(
          externalCodeHash &&
            externalCodeSalt &&
            externalCodeExpiresAt &&
            externalCodeHash !== state.lastConsumedExternalCodeHash &&
            (!state.activationCodeIssuedAt || externalCodeIssuedAt > state.activationCodeIssuedAt)
        );
        const doHasActiveCode = Boolean(
          state.activationCodeHash && !state.activationCodeUsedAt && state.activationCodeExpiresAt && state.activationCodeExpiresAt > nowMs
        );
        const useExternalCode = !doHasActiveCode && externalIsUsable;
        const activeCodeHash = useExternalCode ? externalCodeHash : state.activationCodeHash;
        const activeCodeSalt = useExternalCode ? externalCodeSalt : state.activationCodeSalt;
        const activeCodeExpires = useExternalCode ? externalCodeExpiresAt : state.activationCodeExpiresAt;

        let consumedCode = false;
        let consumedExternal = false;
        if (requireCode && !bootstrapAuthorized) {
          if (!rawCode) {
            return jsonRes(
              {
                ok: false,
                code: 'ENROLLMENT_CODE_REQUIRED',
                error: 'A single-use device activation code from your administrator is required to register this device.',
              },
              403
            );
          }
          if (!activeCodeHash || (state.activationCodeHash && state.activationCodeUsedAt)) {
            return jsonRes(
              {
                ok: false,
                code: 'ENROLLMENT_CODE_INVALID',
                error: 'No active enrollment code is issued for this account. Please request one from your administrator.',
              },
              403
            );
          }
          if (!activeCodeExpires || activeCodeExpires <= nowMs) {
            return jsonRes(
              {
                ok: false,
                code: 'ENROLLMENT_CODE_EXPIRED',
                error: 'Your device activation code has expired. Please request a new code from your administrator.',
              },
              403
            );
          }
          const candidateHash = await hashEnrollmentCode(rawCode, activeCodeSalt || undefined);
          if (!timingSafeEqualHex(candidateHash, activeCodeHash)) {
            const nextAttempts = state.activationCodeAttempts + 1;
            const lockedUntil = nextAttempts >= 5 ? nowMs + 15 * 60 * 1000 : null;
            this.store.putState({
              ...state,
              activationCodeAttempts: nextAttempts,
              activationCodeLockedUntil: lockedUntil,
              updatedAt: nowIso,
            });
            this.store.appendAudit({
              eventType: 'enrollment_code_failed',
              actorEmail: email,
              deviceLabel,
              detail: `Incorrect activation code attempt (${nextAttempts})`,
              createdAt: nowIso,
            });
            return jsonRes(
              {
                ok: false,
                code: 'ENROLLMENT_CODE_INVALID',
                error: lockedUntil
                  ? 'Too many incorrect activation codes. Please wait 15 minutes before trying again.'
                  : 'That activation code is invalid. Please check the code sent by your administrator.',
              },
              403
            );
          }
          consumedCode = true;
          consumedExternal = useExternalCode;
        }

        // Atomically consume challenge and register public key + initial session
        if (!this.store.consumeChallenge(challengeNonce)) {
          return jsonRes(
            { ok: false, code: 'CHALLENGE_INVALID', error: 'Registration challenge was already used.' },
            409
          );
        }

        const sessionId = generateSecureNonce(24);
        const nextSessionVersion = state.sessionVersion + 1;
        const registeredState: StudentDeviceStateRecord = {
          ...state,
          uid,
          email,
          publicKeyJwk: cleanJwk,
          publicKeyThumbprint: thumbprint,
          deviceLabel,
          registeredAt: nowIso,
          lastActiveAt: nowIso,
          deviceStatus: 'active',
          enrollmentState: 'registered',
          currentSessionId: sessionId,
          sessionVersion: nextSessionVersion,
          sessionCreatedAt: nowIso,
          activationCodeHash: consumedCode ? null : state.activationCodeHash,
          activationCodeSalt: consumedCode ? null : state.activationCodeSalt,
          activationCodeExpiresAt: consumedCode ? null : state.activationCodeExpiresAt,
          activationCodeIssuedAt: consumedCode ? state.activationCodeIssuedAt ?? nowMs : state.activationCodeIssuedAt ?? null,
          activationCodeUsedAt: consumedCode ? nowIso : state.activationCodeUsedAt,
          activationCodeAttempts: 0,
          activationCodeLockedUntil: null,
          lastConsumedExternalCodeHash: consumedExternal && externalCodeHash
            ? externalCodeHash
            : state.lastConsumedExternalCodeHash ?? null,
          adminBootstrapConsumedAt: bootstrapAuthorized ? nowIso : state.adminBootstrapConsumedAt ?? null,
          updatedAt: nowIso,
        };
        this.store.putState(registeredState);
        this.store.appendAudit({
          eventType: bootstrapAuthorized ? 'admin_bootstrap_enrolled' : 'device_registered',
          actorEmail: email,
          deviceLabel,
          detail: bootstrapAuthorized
            ? 'Registered administrator primary device using one-time bootstrap authorization.'
            : consumedCode
            ? 'Registered primary device using single-use activation code.'
            : 'Registered primary device.',
          createdAt: nowIso,
        });

        return jsonRes({
          ok: true,
          sessionId,
          sessionVersion: nextSessionVersion,
          consumedExternalCode: consumedExternal,
          adminBootstrapped: bootstrapAuthorized,
          summary: toPublicDeviceSummary(registeredState),
        });
      }

      if (action === '/session/create') {
        if (!uid || !email) {
          return jsonRes({ ok: false, code: 'INVALID_IDENTITY', error: 'Valid student identity required.' }, 400);
        }
        const state = this.ensureState(uid, email);
        if (!state.publicKeyJwk || state.deviceStatus !== 'active') {
          return jsonRes(
            {
              ok: false,
              code: 'DEVICE_NOT_REGISTERED',
              error: 'No active registered device exists for this account.',
            },
            403
          );
        }

        const challengeNonce = typeof body.challengeNonce === 'string' ? body.challengeNonce.trim() : '';
        const signature = typeof body.signature === 'string' ? body.signature.trim() : '';
        const presentedThumbprint = typeof body.publicKeyThumbprint === 'string' ? body.publicKeyThumbprint.trim() : '';

        if (presentedThumbprint && state.publicKeyThumbprint && presentedThumbprint !== state.publicKeyThumbprint) {
          return jsonRes(
            {
              ok: false,
              code: 'DEVICE_MISMATCH',
              error: 'This account is already registered on another device.',
              registeredDeviceLabel: state.deviceLabel,
              lastActiveAt: state.lastActiveAt,
            },
            403
          );
        }

        const challenge = this.store.getChallenge(challengeNonce);
        if (!challenge || challenge.consumed || challenge.purpose !== 'session' || challenge.expiresAt < nowMs) {
          return jsonRes(
            { ok: false, code: 'CHALLENGE_INVALID', error: 'Sign-in verification challenge expired. Please try again.' },
            400
          );
        }

        const message = buildChallengeMessage({
          purpose: 'session',
          uid,
          nonce: challengeNonce,
          publicKeyThumbprint: state.publicKeyThumbprint || '',
        });
        const sigValid = await verifyEcdsaSignature(state.publicKeyJwk, message, signature);
        if (!sigValid) {
          this.store.appendAudit({
            eventType: 'device_mismatch_blocked',
            actorEmail: email,
            deviceLabel: sanitizeDeviceLabel(typeof body.deviceLabel === 'string' ? body.deviceLabel : undefined),
            detail: 'Rejected session creation due to invalid device signature.',
            createdAt: nowIso,
          });
          return jsonRes(
            {
              ok: false,
              code: 'DEVICE_MISMATCH',
              error: 'This account is already registered on another device.',
              registeredDeviceLabel: state.deviceLabel,
              lastActiveAt: state.lastActiveAt,
            },
            403
          );
        }

        if (!this.store.consumeChallenge(challengeNonce)) {
          return jsonRes({ ok: false, code: 'CHALLENGE_INVALID', error: 'Challenge already consumed.' }, 409);
        }

        const sessionId = generateSecureNonce(24);
        const nextVersion = state.sessionVersion + 1;
        const updated: StudentDeviceStateRecord = {
          ...state,
          currentSessionId: sessionId,
          sessionVersion: nextVersion,
          sessionCreatedAt: nowIso,
          lastActiveAt: nowIso,
          updatedAt: nowIso,
        };
        this.store.putState(updated);
        this.store.appendAudit({
          eventType: 'session_created',
          actorEmail: email,
          deviceLabel: state.deviceLabel,
          detail: `Rotated active session to version ${nextVersion}.`,
          createdAt: nowIso,
        });

        return jsonRes({
          ok: true,
          sessionId,
          sessionVersion: nextVersion,
          summary: toPublicDeviceSummary(updated),
        });
      }

      if (action === '/verify-proof') {
        if (!uid) {
          return jsonRes({ ok: false, code: 'INVALID_IDENTITY', error: 'UID required.' }, 400);
        }
        const state = this.ensureState(uid, email);
        if (!state.publicKeyJwk || state.deviceStatus !== 'active') {
          return jsonRes(
            {
              ok: false,
              code: 'DEVICE_NOT_REGISTERED',
              error: 'This account does not have an active registered device.',
              summary: toPublicDeviceSummary(state),
            },
            403
          );
        }

        const proof = body.proof as ProofHeaderValues | undefined;
        const method = typeof body.method === 'string' ? body.method : 'GET';
        const pathAndQuery = typeof body.pathAndQuery === 'string' ? body.pathAndQuery : '/';
        const bodyHashHex = typeof body.bodyHashHex === 'string' ? body.bodyHashHex : '';

        if (!proof || proof.version !== DEVICE_PROOF_VERSION) {
          return jsonRes(
            { ok: false, code: 'DEVICE_PROOF_REQUIRED', error: 'Registered device proof is required.' },
            401
          );
        }

        const tsMs = Number(proof.timestamp);
        if (!Number.isFinite(tsMs) || Math.abs(nowMs - tsMs) > DEVICE_PROOF_MAX_SKEW_MS) {
          return jsonRes(
            {
              ok: false,
              code: 'PROOF_EXPIRED',
              error: 'Device verification timestamp expired. Check your device clock and try again.',
            },
            401
          );
        }

        if (!proof.nonce || proof.nonce.length < 16 || proof.nonce.length > 128) {
          return jsonRes({ ok: false, code: 'PROOF_INVALID', error: 'Invalid device verification nonce.' }, 401);
        }

        // Verify session first (so replaced sessions get an explicit, friendly error)
        if (!state.currentSessionId || !proof.sessionId) {
          return jsonRes(
            {
              ok: false,
              code: 'SESSION_EXPIRED',
              error: 'No active session exists for this device. Please sign in again.',
            },
            401
          );
        }
        if (!timingSafeEqualHex(proof.sessionId, state.currentSessionId)) {
          return jsonRes(
            {
              ok: false,
              code: 'SESSION_REPLACED',
              error: 'A newer sign-in on your registered device replaced this session. Please sign in again.',
            },
            401
          );
        }

        // Verify cryptographic ECDSA signature over full request tuple
        const canonical = buildCanonicalProofMessage({
          method,
          pathAndQuery,
          bodyHashHex,
          timestampMs: proof.timestamp,
          nonce: proof.nonce,
          sessionId: proof.sessionId,
        });
        const sigOk = await verifyEcdsaSignature(state.publicKeyJwk, canonical, proof.signature);
        if (!sigOk) {
          return jsonRes(
            {
              ok: false,
              code: 'DEVICE_PROOF_INVALID',
              error: 'Device signature verification failed. This request does not match the registered device.',
            },
            403
          );
        }

        // Atomically consume nonce to defeat replay attacks (parallel unique nonces all succeed)
        const inserted = this.store.hasOrInsertNonce(proof.nonce, nowMs + DEVICE_NONCE_TTL_MS, nowMs);
        if (!inserted) {
          return jsonRes(
            {
              ok: false,
              code: 'PROOF_REPLAYED',
              error: 'Duplicate request verification detected. Please retry your action.',
            },
            401
          );
        }

        // Update lastActiveAt at most once every 30s to keep writes efficient
        const prevActiveMs = state.lastActiveAt ? Date.parse(state.lastActiveAt) : 0;
        let nextState = state;
        if (!prevActiveMs || nowMs - prevActiveMs > 30_000) {
          nextState = { ...state, lastActiveAt: nowIso, updatedAt: nowIso };
          this.store.putState(nextState);
        }

        return jsonRes({
          ok: true,
          sessionVersion: nextState.sessionVersion,
          summary: toPublicDeviceSummary(nextState),
        });
      }

      if (action === '/session/logout') {
        if (!uid) return jsonRes({ ok: false, code: 'INVALID_IDENTITY', error: 'UID required.' }, 400);
        const state = this.store.getState();
        if (!state || !state.publicKeyJwk || state.deviceStatus !== 'active') {
          return jsonRes(
            { ok: false, code: 'DEVICE_NOT_REGISTERED', error: 'No active registered device exists for this account.' },
            403
          );
        }
        const providedSessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
        if (!providedSessionId || providedSessionId.length < 16 || providedSessionId.length > 256) {
          return jsonRes(
            { ok: false, code: 'SESSION_ID_REQUIRED', error: 'A valid active session identifier is required to sign out.' },
            400
          );
        }
        if (!state.currentSessionId) {
          return jsonRes(
            { ok: false, code: 'SESSION_EXPIRED', error: 'No active session exists for this account.' },
            401
          );
        }
        if (!timingSafeEqualHex(providedSessionId, state.currentSessionId)) {
          return jsonRes(
            { ok: false, code: 'SESSION_REPLACED', error: 'Provided session identifier does not match the active session.' },
            401
          );
        }

        const updated: StudentDeviceStateRecord = {
          ...state,
          currentSessionId: null,
          sessionVersion: state.sessionVersion + 1,
          updatedAt: nowIso,
        };
        this.store.putState(updated);
        this.store.appendAudit({
          eventType: 'session_logout',
          actorEmail: email || state.email,
          deviceLabel: state.deviceLabel,
          detail: 'Student signed out from verified registered device; active session invalidated.',
          createdAt: nowIso,
        });
        return jsonRes({ ok: true, sessionVersion: updated.sessionVersion });
      }

      if (action === '/admin/sync-pending-code') {
        if (!uid || !email) return jsonRes({ ok: false, error: 'UID and email required.' }, 400);
        const codeHash = typeof body.codeHash === 'string' ? body.codeHash : '';
        const codeSalt = typeof body.codeSalt === 'string' ? body.codeSalt : '';
        const expiresAtMs = typeof body.expiresAtMs === 'number' ? body.expiresAtMs : 0;
        const issuedAtMs = typeof body.issuedAtMs === 'number' ? body.issuedAtMs : nowMs;
        if (!codeHash || !codeSalt || expiresAtMs <= nowMs) {
          return jsonRes({ ok: true, synced: false, shouldDeleteKv: true });
        }
        const state = this.ensureState(uid, email);
        if (state.lastConsumedExternalCodeHash === codeHash) {
          return jsonRes({ ok: true, synced: false, shouldDeleteKv: true, summary: toPublicDeviceSummary(state) });
        }
        if (state.activationCodeIssuedAt && issuedAtMs <= state.activationCodeIssuedAt) {
          return jsonRes({ ok: true, synced: false, shouldDeleteKv: true, summary: toPublicDeviceSummary(state) });
        }
        const updated: StudentDeviceStateRecord = {
          ...state,
          activationCodeHash: codeHash,
          activationCodeSalt: codeSalt,
          activationCodeExpiresAt: expiresAtMs,
          activationCodeIssuedAt: issuedAtMs,
          activationCodeUsedAt: null,
          activationCodeAttempts: 0,
          activationCodeLockedUntil: null,
          updatedAt: nowIso,
        };
        this.store.putState(updated);
        this.store.appendAudit({
          eventType: 'enrollment_code_synced',
          actorEmail: typeof body.actorEmail === 'string' ? body.actorEmail : 'system',
          deviceLabel: state.deviceLabel,
          detail: 'Promoted pre-login pending activation code into strongly consistent device record.',
          createdAt: nowIso,
        });
        return jsonRes({ ok: true, synced: true, shouldDeleteKv: true, summary: toPublicDeviceSummary(updated) });
      }

      if (action === '/admin/issue-code') {
        if (!uid || !email) return jsonRes({ ok: false, error: 'UID and email required.' }, 400);
        if (!this.store.checkAndBumpRateLimit('admin:issue_code', 20, 15 * 60 * 1000, nowMs)) {
          return jsonRes(
            { ok: false, code: 'RATE_LIMITED', error: 'Too many activation codes issued for this student recently. Please wait a few minutes.' },
            429
          );
        }
        const codeHash = typeof body.codeHash === 'string' ? body.codeHash : '';
        const codeSalt = typeof body.codeSalt === 'string' ? body.codeSalt : '';
        const expiresAtMs = typeof body.expiresAtMs === 'number' ? body.expiresAtMs : nowMs + 7 * 24 * 60 * 60 * 1000;
        const issuedAtMs = typeof body.issuedAtMs === 'number' ? body.issuedAtMs : nowMs;
        const actorEmail = typeof body.actorEmail === 'string' ? body.actorEmail : 'admin';

        if (!codeHash || !codeSalt) {
          return jsonRes({ ok: false, error: 'Hashed activation code required.' }, 400);
        }

        const state = this.ensureState(uid, email);
        const updated: StudentDeviceStateRecord = {
          ...state,
          activationCodeHash: codeHash,
          activationCodeSalt: codeSalt,
          activationCodeExpiresAt: expiresAtMs,
          activationCodeIssuedAt: Math.max(issuedAtMs, (state.activationCodeIssuedAt || 0) + 1),
          activationCodeUsedAt: null,
          activationCodeAttempts: 0,
          activationCodeLockedUntil: null,
          updatedAt: nowIso,
        };
        this.store.putState(updated);
        this.store.appendAudit({
          eventType: 'enrollment_code_issued',
          actorEmail,
          deviceLabel: state.deviceLabel,
          detail: `Single-use enrollment code issued (expires ${new Date(expiresAtMs).toISOString()}).`,
          createdAt: nowIso,
        });
        return jsonRes({ ok: true, summary: toPublicDeviceSummary(updated) });
      }

      if (action === '/admin/reset-device') {
        if (!uid) return jsonRes({ ok: false, error: 'UID required.' }, 400);
        const actorEmail = typeof body.actorEmail === 'string' ? body.actorEmail : 'admin';
        const reason = sanitizeDeviceLabel(typeof body.reason === 'string' ? body.reason : 'Administrator reset');
        const state = this.ensureState(uid, email);
        const previousLabel = state.deviceLabel;

        const updated: StudentDeviceStateRecord = {
          ...state,
          publicKeyJwk: null,
          publicKeyThumbprint: null,
          deviceLabel: null,
          registeredAt: null,
          deviceStatus: 'reset',
          enrollmentState: 'reset',
          currentSessionId: null,
          sessionVersion: state.sessionVersion + 1,
          sessionCreatedAt: null,
          activationCodeHash: null,
          activationCodeSalt: null,
          activationCodeExpiresAt: null,
          activationCodeUsedAt: null,
          activationCodeAttempts: 0,
          activationCodeLockedUntil: null,
          adminBootstrapConsumedAt: null,
          updatedAt: nowIso,
        };
        this.store.putState(updated);
        this.store.clearAllChallenges();
        this.store.appendAudit({
          eventType: 'device_reset',
          actorEmail,
          deviceLabel: previousLabel,
          detail: `Registered device reset (${reason}). Previous key and active sessions revoked.`,
          createdAt: nowIso,
        });
        return jsonRes({ ok: true, summary: toPublicDeviceSummary(updated) });
      }

      if (action === '/admin/revoke-sessions') {
        if (!uid) return jsonRes({ ok: false, error: 'UID required.' }, 400);
        const actorEmail = typeof body.actorEmail === 'string' ? body.actorEmail : 'admin';
        const state = this.ensureState(uid, email);
        const updated: StudentDeviceStateRecord = {
          ...state,
          currentSessionId: null,
          sessionVersion: state.sessionVersion + 1,
          updatedAt: nowIso,
        };
        this.store.putState(updated);
        this.store.appendAudit({
          eventType: 'sessions_revoked',
          actorEmail,
          deviceLabel: state.deviceLabel,
          detail: 'All active sessions revoked by administrator.',
          createdAt: nowIso,
        });
        return jsonRes({ ok: true, summary: toPublicDeviceSummary(updated) });
      }

      if (action === '/admin/consume-bootstrap-attempt') {
        if (!uid || !email) {
          return jsonRes({ ok: false, code: 'INVALID_IDENTITY', error: 'Valid administrator identity required.' }, 400);
        }
        const state = this.ensureState(uid, email);
        if (state.publicKeyJwk && state.deviceStatus === 'active') {
          return jsonRes(
            {
              ok: false,
              code: 'DEVICE_ALREADY_REGISTERED',
              error: 'This account is already registered on another device.',
              registeredDeviceLabel: state.deviceLabel,
              lastActiveAt: state.lastActiveAt,
            },
            409
          );
        }
        if (state.adminBootstrapConsumedAt) {
          return jsonRes(
            {
              ok: false,
              code: 'BOOTSTRAP_ALREADY_CONSUMED',
              error: 'Administrator first-device bootstrap was already used for this account state. Use a device reset or activation code.',
            },
            403
          );
        }
        if (!this.store.checkAndBumpRateLimit('enroll:admin_bootstrap', 5, 15 * 60 * 1000, nowMs)) {
          this.store.appendAudit({
            eventType: 'admin_bootstrap_rate_limited',
            actorEmail: email,
            deviceLabel: null,
            detail: 'Administrator bootstrap attempt blocked by 15-minute rate limit (max 5 attempts).',
            createdAt: nowIso,
          });
          return jsonRes(
            {
              ok: false,
              code: 'RATE_LIMITED',
              error: 'Too many administrator bootstrap attempts. Please wait 15 minutes before trying again.',
            },
            429
          );
        }
        return jsonRes({ ok: true, allowed: true });
      }

      if (action === '/admin/log-event') {
        if (!uid) return jsonRes({ ok: false, error: 'UID required.' }, 400);
        const eventType =
          typeof body.eventType === 'string' && /^[a-z0-9_]{3,64}$/.test(body.eventType)
            ? body.eventType
            : 'security_event';
        const detail = sanitizeDeviceLabel(typeof body.detail === 'string' ? body.detail : 'Security event');
        this.store.appendAudit({
          eventType,
          actorEmail: email || 'unknown',
          deviceLabel: null,
          detail,
          createdAt: nowIso,
        });
        return jsonRes({ ok: true });
      }

      return jsonRes({ ok: false, error: 'Unknown device DO action.' }, 404);
    });
  }
}

/**
 * In-memory PersistenceBackend used by local dev (`server.ts`) and automated tests.
 */
export function createMemoryDevicePersistence(): PersistenceBackend {
  let state: StudentDeviceStateRecord | null = null;
  const challenges = new Map<string, ChallengeRow>();
  const nonces = new Map<string, number>();
  const audit: DeviceAuditEntry[] = [];
  let nextAuditId = 1;
  const rateLimits = new Map<string, RateLimitRow>();

  return {
    getState() {
      return state ? { ...state } : null;
    },
    putState(next) {
      state = { ...next };
    },
    putChallenge(row) {
      challenges.set(row.nonce, { ...row });
    },
    getChallenge(nonce) {
      const row = challenges.get(nonce);
      return row ? { ...row } : null;
    },
    consumeChallenge(nonce) {
      const row = challenges.get(nonce);
      if (!row || row.consumed) return false;
      row.consumed = true;
      return true;
    },
    pruneChallenges(nowMs) {
      for (const [key, row] of challenges.entries()) {
        if (row.expiresAt <= nowMs || row.consumed) challenges.delete(key);
      }
    },
    clearAllChallenges() {
      challenges.clear();
    },
    hasOrInsertNonce(nonce, expiresAt, nowMs) {
      for (const [key, exp] of nonces.entries()) {
        if (exp <= nowMs) nonces.delete(key);
      }
      if (nonces.has(nonce)) return false;
      nonces.set(nonce, expiresAt);
      return true;
    },
    appendAudit(entry) {
      audit.unshift({ ...entry, id: nextAuditId++ });
      if (audit.length > 200) audit.length = 200;
    },
    listAudit(limit = 25) {
      return audit.slice(0, limit);
    },
    checkAndBumpRateLimit(bucket, maxRequests, windowMs, nowMs) {
      const current = rateLimits.get(bucket);
      if (!current || nowMs - current.windowStart >= windowMs) {
        rateLimits.set(bucket, { count: 1, windowStart: nowMs });
        return true;
      }
      if (current.count >= maxRequests) return false;
      current.count += 1;
      return true;
    },
  };
}

/**
 * Drop-in DurableObjectNamespaceLike adapter for local development & unit testing.
 * Keeps one serialized StudentDeviceController per Firebase UID, matching Cloudflare DO guarantees.
 */
export function createInMemoryDeviceDONamespace(): DurableObjectNamespaceLike {
  const instances = new Map<string, StudentDeviceController>();
  return {
    idFromName(name: string) {
      return { toString: () => `do:${name}` };
    },
    get(id: { toString(): string }) {
      const key = id.toString();
      let ctrl = instances.get(key);
      if (!ctrl) {
        ctrl = new StudentDeviceController(createMemoryDevicePersistence());
        instances.set(key, ctrl);
      }
      return {
        fetch: (req: Request) => ctrl!.handle(req),
      };
    },
  };
}

interface SqlStorageLike {
  exec(query: string, ...bindings: unknown[]): {
    toArray(): Array<Record<string, unknown>>;
    one?: () => Record<string, unknown>;
  };
}

interface DurableObjectStateLike {
  storage: {
    sql?: SqlStorageLike;
  };
}

function createSqlitePersistence(sql: SqlStorageLike): PersistenceBackend {
  sql.exec(`
    CREATE TABLE IF NOT EXISTS device_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      payload TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS challenges (
      nonce TEXT PRIMARY KEY,
      purpose TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      consumed INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS used_nonces (
      nonce TEXT PRIMARY KEY,
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_type TEXT NOT NULL,
      actor_email TEXT NOT NULL,
      device_label TEXT,
      detail TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS rate_limits (
      bucket TEXT PRIMARY KEY,
      count INTEGER NOT NULL,
      window_start INTEGER NOT NULL
    );
  `);

  return {
    getState() {
      const rows = sql.exec('SELECT payload FROM device_state WHERE id = 1').toArray();
      if (!rows.length || typeof rows[0].payload !== 'string') return null;
      return JSON.parse(rows[0].payload) as StudentDeviceStateRecord;
    },
    putState(next) {
      sql.exec(
        'INSERT INTO device_state (id, payload) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload',
        JSON.stringify(next)
      );
    },
    putChallenge(row) {
      sql.exec(
        'INSERT OR REPLACE INTO challenges (nonce, purpose, expires_at, consumed) VALUES (?, ?, ?, ?)',
        row.nonce,
        row.purpose,
        row.expiresAt,
        row.consumed ? 1 : 0
      );
    },
    getChallenge(nonce) {
      const rows = sql
        .exec('SELECT nonce, purpose, expires_at, consumed FROM challenges WHERE nonce = ?', nonce)
        .toArray();
      if (!rows.length) return null;
      const r = rows[0];
      return {
        nonce: String(r.nonce),
        purpose: r.purpose === 'session' ? 'session' : 'enroll',
        expiresAt: Number(r.expires_at),
        consumed: Number(r.consumed) === 1,
      };
    },
    consumeChallenge(nonce) {
      const rows = sql
        .exec('SELECT consumed FROM challenges WHERE nonce = ?', nonce)
        .toArray();
      if (!rows.length || Number(rows[0].consumed) === 1) return false;
      sql.exec('UPDATE challenges SET consumed = 1 WHERE nonce = ?', nonce);
      return true;
    },
    pruneChallenges(nowMs) {
      sql.exec('DELETE FROM challenges WHERE expires_at <= ? OR consumed = 1', nowMs);
    },
    clearAllChallenges() {
      sql.exec('DELETE FROM challenges');
    },
    hasOrInsertNonce(nonce, expiresAt, nowMs) {
      sql.exec('DELETE FROM used_nonces WHERE expires_at <= ?', nowMs);
      const existing = sql.exec('SELECT nonce FROM used_nonces WHERE nonce = ?', nonce).toArray();
      if (existing.length > 0) return false;
      sql.exec('INSERT INTO used_nonces (nonce, expires_at) VALUES (?, ?)', nonce, expiresAt);
      return true;
    },
    appendAudit(entry) {
      sql.exec(
        'INSERT INTO audit_log (event_type, actor_email, device_label, detail, created_at) VALUES (?, ?, ?, ?, ?)',
        entry.eventType,
        entry.actorEmail,
        entry.deviceLabel,
        entry.detail,
        entry.createdAt
      );
      sql.exec(
        'DELETE FROM audit_log WHERE id NOT IN (SELECT id FROM audit_log ORDER BY id DESC LIMIT 200)'
      );
    },
    listAudit(limit = 25) {
      const rows = sql
        .exec(
          'SELECT id, event_type, actor_email, device_label, detail, created_at FROM audit_log ORDER BY id DESC LIMIT ?',
          limit
        )
        .toArray();
      return rows.map((r) => ({
        id: Number(r.id),
        eventType: String(r.event_type),
        actorEmail: String(r.actor_email),
        deviceLabel: r.device_label === null || r.device_label === undefined ? null : String(r.device_label),
        detail: String(r.detail),
        createdAt: String(r.created_at),
      }));
    },
    checkAndBumpRateLimit(bucket, maxRequests, windowMs, nowMs) {
      const rows = sql
        .exec('SELECT count, window_start FROM rate_limits WHERE bucket = ?', bucket)
        .toArray();
      if (!rows.length || nowMs - Number(rows[0].window_start) >= windowMs) {
        sql.exec(
          'INSERT INTO rate_limits (bucket, count, window_start) VALUES (?, 1, ?) ON CONFLICT(bucket) DO UPDATE SET count = 1, window_start = excluded.window_start',
          bucket,
          nowMs
        );
        return true;
      }
      const count = Number(rows[0].count);
      if (count >= maxRequests) return false;
      sql.exec('UPDATE rate_limits SET count = ? WHERE bucket = ?', count + 1, bucket);
      return true;
    },
  };
}

/**
 * Cloudflare Workers SQLite-backed Durable Object class.
 * Exported from `src/worker.ts` and bound as `STUDENT_DEVICE_DO` in `wrangler.jsonc`.
 */
export class StudentDeviceDO {
  private readonly controller: StudentDeviceController;

  constructor(state: DurableObjectStateLike) {
    if (!state.storage.sql) {
      throw new Error('StudentDeviceDO requires SQLite storage migration in wrangler.jsonc.');
    }
    this.controller = new StudentDeviceController(createSqlitePersistence(state.storage.sql));
  }

  async fetch(request: Request): Promise<Response> {
    try {
      return await this.controller.handle(request);
    } catch {
      return jsonRes(
        {
          ok: false,
          code: 'DEVICE_SERVICE_UNAVAILABLE',
          error: 'Device verification storage is temporarily unavailable. Please try again in a moment.',
        },
        503
      );
    }
  }
}
