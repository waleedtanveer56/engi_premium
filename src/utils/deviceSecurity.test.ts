import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, it } from 'node:test';
import firebaseConfig from '../../firebase-applet-config.json';
import { type KVNamespaceLike, type WorkerApiEnv } from '../../server/api';
import { getProtectedCourseBundle } from '../../server/courseContent';
import type { JwkKey } from '../../server/firebaseJwt';
import { StudentDeviceDO, createInMemoryDeviceDONamespace } from '../../server/studentDeviceDO';
import worker from '../worker';
import {
  PROOF_HEADERS,
  buildCanonicalProofMessage,
  buildChallengeMessage,
  computePublicKeyThumbprint,
  generateSecureNonce,
  isValidPublicJwkEC,
  sanitizePublicJwk,
  sha256Hex,
  signMessageWithDeviceKey,
} from './deviceProof';

function createMemoryKv(): KVNamespaceLike & { raw: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    raw: store,
    async get(key: string) {
      return store.get(key) ?? null;
    },
    async put(key: string, value: string) {
      store.set(key, value);
    },
    async delete(key: string) {
      store.delete(key);
    },
    async list(options?: { prefix?: string }) {
      const prefix = options?.prefix || '';
      const keys = Array.from(store.keys())
        .filter((k) => k.startsWith(prefix))
        .map((name) => ({ name }));
      return { keys, list_complete: true };
    },
  };
}

function toBase64Url(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  return Buffer.from(bytes)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

async function generateRsaFixture(kid = 'firebase-kid-sec-1') {
  const { publicKey, privateKey } = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  );
  const jwk = (await crypto.subtle.exportKey('jwk', publicKey)) as JwkKey;
  jwk.kid = kid;
  jwk.alg = 'RS256';
  jwk.use = 'sig';
  return { jwk, privateKey };
}

async function signJwt(
  privateKey: CryptoKey,
  claims: Record<string, unknown>,
  kid = 'firebase-kid-sec-1'
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = toBase64Url(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' }));
  const payload = toBase64Url(
    JSON.stringify({
      iss: `https://securetoken.google.com/${firebaseConfig.projectId}`,
      aud: firebaseConfig.projectId,
      sub: 'uid-student-a',
      email: 'student.a@example.com',
      email_verified: true,
      iat: now - 10,
      exp: now + 3600,
      auth_time: now - 10,
      ...claims,
    })
  );
  const sig = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    privateKey,
    new TextEncoder().encode(`${header}.${payload}`)
  );
  return `${header}.${payload}.${toBase64Url(new Uint8Array(sig))}`;
}

async function generateDeviceKeyPair() {
  const kp = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign', 'verify']
  );
  const rawJwk = await crypto.subtle.exportKey('jwk', kp.publicKey);
  assert.ok(isValidPublicJwkEC(rawJwk), 'Expected valid EC P-256 public JWK');
  const publicKeyJwk = sanitizePublicJwk(rawJwk);
  const thumbprint = await computePublicKeyThumbprint(publicKeyJwk);
  return { privateKey: kp.privateKey, publicKey: kp.publicKey, publicKeyJwk, thumbprint };
}

function createWorkerAssetsMock() {
  return {
    async fetch(request: Request): Promise<Response> {
      const url = new URL(request.url);
      if (url.pathname.startsWith('/assets/aistudio/')) {
        return new Response('%PDF-1.4-PROTECTED-CONTENT', {
          status: 200,
          headers: { 'content-type': 'application/pdf' },
        });
      }
      return new Response('<html><body>SPA</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    },
  };
}

async function makeSignedRequest(params: {
  url: string;
  method?: string;
  body?: string;
  token: string;
  sessionId: string;
  thumbprint: string;
  privateKey: CryptoKey;
  timestampMs?: number;
  nonce?: string;
}): Promise<Request> {
  const method = (params.method || 'GET').toUpperCase();
  const parsed = new URL(params.url);
  const pathAndQuery = `${parsed.pathname}${parsed.search}`;
  const timestampMs = String(params.timestampMs ?? Date.now());
  const nonce = params.nonce ?? generateSecureNonce(18);
  const bodyHashHex = await sha256Hex(params.body || '');
  const canonical = buildCanonicalProofMessage({
    method,
    pathAndQuery,
    timestampMs,
    nonce,
    sessionId: params.sessionId,
    bodyHashHex,
  });
  const signature = await signMessageWithDeviceKey(params.privateKey, canonical);
  const headers = new Headers({
    authorization: `Bearer ${params.token}`,
    [PROOF_HEADERS.SESSION_ID]: params.sessionId,
    [PROOF_HEADERS.TIMESTAMP]: timestampMs,
    [PROOF_HEADERS.NONCE]: nonce,
    [PROOF_HEADERS.SIGNATURE]: signature,
    [PROOF_HEADERS.VERSION]: '1',
  });
  if (params.body !== undefined) {
    headers.set('content-type', 'application/json');
  }
  return new Request(params.url, { method, headers, body: params.body });
}

async function setupEnv(mode: 'off' | 'observe' | 'enforce' = 'enforce', requireCode = true) {
  const { jwk, privateKey: rsaKey } = await generateRsaFixture();
  const kv = createMemoryKv();
  const doNamespace = createInMemoryDeviceDONamespace();
  const now = Math.floor(Date.now() / 1000);

  const approve = async (email: string) => {
    await kv.put(
      `approved:${email}`,
      JSON.stringify({
        email,
        status: 'approved',
        addedBy: 'admin@example.com',
        addedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })
    );
  };

  await approve('student.a@example.com');
  await approve('admin@example.com');

  const env: WorkerApiEnv & { ASSETS: ReturnType<typeof createWorkerAssetsMock> } = {
    APPROVED_STUDENTS_KV: kv,
    STUDENT_DEVICE_DO: doNamespace,
    ADMIN_EMAILS: 'admin@example.com',
    ADMIN_BOOTSTRAP_SECRET: 'test-bootstrap-secret-999',
    ADMIN_BOOTSTRAP_EXPIRES_AT: new Date(Date.now() + 24 * 3600_000).toISOString(),
    REQUIRE_ADMIN_DEVICE: 'true',
    DEVICE_ENFORCEMENT_MODE: mode,
    REQUIRE_ENROLLMENT_CODE: requireCode ? 'true' : 'false',
    ASSETS: createWorkerAssetsMock(),
    tokenVerifierOptions: { jwks: [jwk], nowSeconds: now },
  };

  const studentToken = await signJwt(rsaKey, {
    sub: 'uid-student-a',
    email: 'student.a@example.com',
  });
  const adminToken = await signJwt(rsaKey, {
    sub: 'uid-admin',
    email: 'admin@example.com',
  });
  const staleAdminToken = await signJwt(rsaKey, {
    sub: 'uid-admin',
    email: 'admin@example.com',
    auth_time: now - 30 * 60, // 30 min old (> 15 min reauth window)
  });

  return { env, kv, rsaKey, studentToken, adminToken, staleAdminToken, approve };
}

type TestWorkerEnv = WorkerApiEnv & { ASSETS: ReturnType<typeof createWorkerAssetsMock> };

async function bootstrapAdminDevice(env: TestWorkerEnv, adminToken: string) {
  const adminKey = await generateDeviceKeyPair();
  const res = await enrollDevice(
    env,
    adminToken,
    adminKey,
    undefined,
    'uid-admin',
    'test-bootstrap-secret-999'
  );
  assert.equal(res.status, 200, 'Expected admin bootstrap enrollment to succeed');
  const data = (await res.json()) as { ok: boolean; sessionId: string; adminBootstrapped?: boolean };
  assert.equal(data.ok, true);
  assert.equal(data.adminBootstrapped, true);
  return { adminKey, adminSessionId: data.sessionId };
}

async function issueEnrollmentCode(
  env: TestWorkerEnv,
  adminToken: string,
  adminKey: Awaited<ReturnType<typeof generateDeviceKeyPair>>,
  adminSessionId: string,
  email: string
) {
  const res = await worker.fetch(
    await makeSignedRequest({
      url: 'https://engi.example.com/api/admin/devices/issue-code',
      method: 'POST',
      body: JSON.stringify({ email, expiresInHours: 24 }),
      token: adminToken,
      sessionId: adminSessionId,
      thumbprint: adminKey.thumbprint,
      privateKey: adminKey.privateKey,
    }),
    env
  );
  assert.equal(res.status, 200);
  const data = (await res.json()) as { ok: boolean; enrollmentCode: string };
  assert.equal(data.ok, true);
  assert.ok(data.enrollmentCode.length >= 10);
  return data.enrollmentCode;
}

async function enrollDevice(
  env: TestWorkerEnv,
  token: string,
  deviceKey: Awaited<ReturnType<typeof generateDeviceKeyPair>>,
  enrollmentCode?: string,
  uid = 'uid-student-a',
  adminBootstrapSecret?: string
) {
  const chRes = await worker.fetch(
    new Request('https://engi.example.com/api/device/challenge', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ purpose: 'enroll' }),
    }),
    env
  );
  assert.equal(chRes.status, 200);
  const chData = (await chRes.json()) as { nonce: string };
  const sig = await signMessageWithDeviceKey(
    deviceKey.privateKey,
    buildChallengeMessage({
      purpose: 'enroll',
      uid,
      nonce: chData.nonce,
      publicKeyThumbprint: deviceKey.thumbprint,
    })
  );
  return worker.fetch(
    new Request('https://engi.example.com/api/device/enroll', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        challengeNonce: chData.nonce,
        signature: sig,
        publicKeyJwk: deviceKey.publicKeyJwk,
        deviceLabel: 'Chrome on Windows',
        enrollmentCode,
        adminBootstrapSecret,
      }),
    }),
    env
  );
}

async function createSession(
  env: TestWorkerEnv,
  token: string,
  deviceKey: Awaited<ReturnType<typeof generateDeviceKeyPair>>,
  uid = 'uid-student-a'
) {
  const chRes = await worker.fetch(
    new Request('https://engi.example.com/api/device/challenge', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ purpose: 'session' }),
    }),
    env
  );
  assert.equal(chRes.status, 200);
  const chData = (await chRes.json()) as { nonce: string };
  const sig = await signMessageWithDeviceKey(
    deviceKey.privateKey,
    buildChallengeMessage({
      purpose: 'session',
      uid,
      nonce: chData.nonce,
      publicKeyThumbprint: deviceKey.thumbprint,
    })
  );
  return worker.fetch(
    new Request('https://engi.example.com/api/device/session', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        challengeNonce: chData.nonce,
        signature: sig,
        publicKeyThumbprint: deviceKey.thumbprint,
        deviceLabel: 'Chrome on Windows',
      }),
    }),
    env
  );
}

describe('Single-Device Cryptographic Security Upgrade', () => {
  it('enforces single-device registration, blocks second device, and serializes concurrent race to strictly 1 winner', async () => {
    const { env, studentToken, adminToken } = await setupEnv('enforce', false);
    const deviceA = await generateDeviceKeyPair();
    const deviceB = await generateDeviceKeyPair();

    // Concurrent race between Device A and Device B
    const [resA, resB] = await Promise.all([
      enrollDevice(env, studentToken, deviceA),
      enrollDevice(env, studentToken, deviceB),
    ]);

    const statuses = [resA.status, resB.status].sort();
    assert.deepEqual(statuses, [200, 409]);

    const winnerRes = resA.status === 200 ? resA : resB;
    const loserRes = resA.status === 200 ? resB : resA;
    const winnerData = (await winnerRes.json()) as { ok: boolean; sessionId: string };
    const loserData = (await loserRes.json()) as { ok: boolean; code: string };
    assert.equal(winnerData.ok, true);
    assert.ok(winnerData.sessionId);
    assert.equal(loserData.code, 'DEVICE_ALREADY_REGISTERED');

    // Unregistered admin device MUST be rejected on /api/admin/*
    const unregisteredAdminRes = await worker.fetch(
      new Request('https://engi.example.com/api/admin/devices', {
        headers: { authorization: `Bearer ${adminToken}` },
      }),
      env
    );
    assert.equal(unregisteredAdminRes.status, 403);

    // Bootstrap admin's registered device and verify admin device listing never leaks secrets/private keys
    const { adminKey, adminSessionId } = await bootstrapAdminDevice(env, adminToken);
    const listRes = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/admin/devices',
        token: adminToken,
        sessionId: adminSessionId,
        thumbprint: adminKey.thumbprint,
        privateKey: adminKey.privateKey,
      }),
      env
    );
    assert.equal(listRes.status, 200);
    const listJson = await listRes.text();
    assert.equal(listJson.includes('"d":'), false);
    assert.equal(listJson.includes('privateKey'), false);
    assert.equal(listJson.includes('test-bootstrap-secret-999'), false);
  });

  it('rejects missing, invalid, reused, and locked-out enrollment codes while storing only hashes', async () => {
    const { env, kv, studentToken, adminToken } = await setupEnv('enforce', true);
    const deviceA = await generateDeviceKeyPair();

    // Missing code rejected
    const missingRes = await enrollDevice(env, studentToken, deviceA);
    assert.equal(missingRes.status, 403);
    assert.equal(((await missingRes.json()) as { code: string }).code, 'ENROLLMENT_CODE_REQUIRED');

    // Bootstrap admin and issue real code; verify plaintext is NEVER stored in KV
    const { adminKey, adminSessionId } = await bootstrapAdminDevice(env, adminToken);
    const code = await issueEnrollmentCode(
      env,
      adminToken,
      adminKey,
      adminSessionId,
      'student.a@example.com'
    );
    const kvDump = Array.from(kv.raw.values()).join('\n');
    assert.equal(kvDump.includes(code), false);

    // First verify pre-login code sync works on session check
    const sessCheck = await worker.fetch(
      new Request('https://engi.example.com/api/auth/session', {
        headers: { authorization: `Bearer ${studentToken}` },
      }),
      env
    );
    assert.equal(sessCheck.status, 200);

    // Wrong codes fail and trigger lockout after 5 attempts
    for (let i = 0; i < 5; i += 1) {
      const bad = await enrollDevice(env, studentToken, deviceA, 'AAAA-BBBB-CCCC');
      assert.equal(bad.status, 403);
    }
    const locked = await enrollDevice(env, studentToken, deviceA, code);
    assert.equal(locked.status, 429);
  });

  it('enforces cryptographic request proofs, rejects tampering, rejects nonce replay, and allows parallel valid requests', async () => {
    const { env, studentToken, adminToken } = await setupEnv('enforce', true);
    const deviceA = await generateDeviceKeyPair();
    const deviceB = await generateDeviceKeyPair();

    const { adminKey, adminSessionId } = await bootstrapAdminDevice(env, adminToken);
    const code = await issueEnrollmentCode(
      env,
      adminToken,
      adminKey,
      adminSessionId,
      'student.a@example.com'
    );
    const enrollRes = await enrollDevice(env, studentToken, deviceA, code);
    assert.equal(enrollRes.status, 200);
    const { sessionId } = (await enrollRes.json()) as { sessionId: string };

    // Reuse of already-consumed enrollment code fails
    const secondEnroll = await enrollDevice(env, studentToken, deviceB, code);
    assert.equal(secondEnroll.status, 409);

    // Request without device proof fails in enforce mode
    const noProofRes = await worker.fetch(
      new Request('https://engi.example.com/api/course/bundle', {
        headers: { authorization: `Bearer ${studentToken}` },
      }),
      env
    );
    assert.equal(noProofRes.status, 401);

    // Valid signed requests in parallel with distinct nonces all succeed & include private no-store
    const urls = [
      'https://engi.example.com/api/course/bundle',
      'https://engi.example.com/api/course/lessons',
      'https://engi.example.com/api/course/lessons/1',
      'https://engi.example.com/api/course/question-banks',
      'https://engi.example.com/api/course/mocks',
      'https://engi.example.com/api/course/mocks/mock-1',
      'https://engi.example.com/api/course/vocabulary',
      'https://engi.example.com/api/course/knowledge-base',
      'https://engi.example.com/api/course/reference-library',
      'https://engi.example.com/assets/aistudio/faqs_390712b9.pdf',
    ];
    const results = await Promise.all(
      urls.map(async (url) =>
        worker.fetch(
          await makeSignedRequest({
            url,
            token: studentToken,
            sessionId,
            thumbprint: deviceA.thumbprint,
            privateKey: deviceA.privateKey,
          }),
          env
        )
      )
    );
    for (let i = 0; i < results.length; i += 1) {
      assert.equal(results[i].status, 200, `Expected 200 for ${urls[i]}`);
      assert.equal(results[i].headers.get('cache-control'), 'private, no-store');
    }

    // Replayed nonce on same endpoint must be rejected
    const reusedNonce = generateSecureNonce(18);
    const firstUse = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/course/lessons',
        token: studentToken,
        sessionId,
        thumbprint: deviceA.thumbprint,
        privateKey: deviceA.privateKey,
        nonce: reusedNonce,
      }),
      env
    );
    assert.equal(firstUse.status, 200);

    const replaySame = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/course/lessons',
        token: studentToken,
        sessionId,
        thumbprint: deviceA.thumbprint,
        privateKey: deviceA.privateKey,
        nonce: reusedNonce,
      }),
      env
    );
    assert.equal(replaySame.status, 401);
    assert.equal(((await replaySame.json()) as { code: string }).code, 'PROOF_REPLAYED');

    // Proof signed with wrong private key (Device B) rejected
    const wrongKeyReq = await makeSignedRequest({
      url: 'https://engi.example.com/api/course/lessons',
      token: studentToken,
      sessionId,
      thumbprint: deviceA.thumbprint,
      privateKey: deviceB.privateKey,
    });
    const wrongKeyRes = await worker.fetch(wrongKeyReq, env);
    assert.equal(wrongKeyRes.status, 403);

    // Proof signed for /api/course/lessons replayed against /api/course/mocks rejected
    const forgedReq = await makeSignedRequest({
      url: 'https://engi.example.com/api/course/lessons',
      token: studentToken,
      sessionId,
      thumbprint: deviceA.thumbprint,
      privateKey: deviceA.privateKey,
    });
    const tamperedPathRes = await worker.fetch(
      new Request('https://engi.example.com/api/course/mocks', {
        method: 'GET',
        headers: forgedReq.headers,
      }),
      env
    );
    assert.equal(tamperedPathRes.status, 403);

    // Expired timestamp rejected
    const staleRes = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/course/lessons',
        token: studentToken,
        sessionId,
        thumbprint: deviceA.thumbprint,
        privateKey: deviceA.privateKey,
        timestampMs: Date.now() - 15 * 60 * 1000,
      }),
      env
    );
    assert.equal(staleRes.status, 401);

    // Tampered query string rejected
    const querySigned = await makeSignedRequest({
      url: 'https://engi.example.com/api/course/lessons?a=1',
      token: studentToken,
      sessionId,
      thumbprint: deviceA.thumbprint,
      privateKey: deviceA.privateKey,
    });
    const queryTamperedRes = await worker.fetch(
      new Request('https://engi.example.com/api/course/lessons?a=2', {
        method: 'GET',
        headers: querySigned.headers,
      }),
      env
    );
    assert.equal(queryTamperedRes.status, 403);
  });

  it('replaces previous session on new login, revokes on logout, and requires recent auth for admin reset', async () => {
    const { env, studentToken, adminToken, staleAdminToken } = await setupEnv('enforce', true);
    const deviceA = await generateDeviceKeyPair();
    const deviceB = await generateDeviceKeyPair();

    const { adminKey, adminSessionId } = await bootstrapAdminDevice(env, adminToken);
    const code1 = await issueEnrollmentCode(
      env,
      adminToken,
      adminKey,
      adminSessionId,
      'student.a@example.com'
    );
    const enrollRes = await enrollDevice(env, studentToken, deviceA, code1);
    const { sessionId: session1 } = (await enrollRes.json()) as { sessionId: string };

    // Rotating session creates session2 and invalidates session1
    const rotateRes = await createSession(env, studentToken, deviceA);
    assert.equal(rotateRes.status, 200);
    const { sessionId: session2 } = (await rotateRes.json()) as { sessionId: string };
    assert.notEqual(session1, session2);

    const oldSessionRes = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/course/lessons',
        token: studentToken,
        sessionId: session1,
        thumbprint: deviceA.thumbprint,
        privateKey: deviceA.privateKey,
      }),
      env
    );
    assert.equal(oldSessionRes.status, 401);
    assert.equal(((await oldSessionRes.json()) as { code: string }).code, 'SESSION_REPLACED');

    const newSessionRes = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/course/lessons',
        token: studentToken,
        sessionId: session2,
        thumbprint: deviceA.thumbprint,
        privateKey: deviceA.privateKey,
      }),
      env
    );
    assert.equal(newSessionRes.status, 200);

    // Non-admin and forged x-admin-secret header are rejected
    const forgedAdmin = await worker.fetch(
      new Request('https://engi.example.com/api/admin/devices/reset', {
        method: 'POST',
        headers: {
          'x-admin-secret': 'anything',
          authorization: `Bearer ${studentToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ email: 'student.a@example.com' }),
      }),
      env
    );
    assert.equal(forgedAdmin.status, 401); // No device proof even attempted

    // Stale admin auth_time (> 15m) rejected with REAUTH_REQUIRED on reset, issue-code, revoke-sessions, users/status, and DELETE allowlist
    for (const [url, method, body] of [
      ['https://engi.example.com/api/admin/devices/reset', 'POST', { email: 'student.a@example.com' }],
      ['https://engi.example.com/api/admin/devices/issue-code', 'POST', { email: 'student.a@example.com' }],
      ['https://engi.example.com/api/admin/devices/revoke-sessions', 'POST', { email: 'student.a@example.com' }],
      ['https://engi.example.com/api/admin/users/status', 'POST', { email: 'student.a@example.com', disabled: true }],
      ['https://engi.example.com/api/admin/allowlist', 'DELETE', { email: 'student.a@example.com' }],
    ] as const) {
      const staleRes = await worker.fetch(
        await makeSignedRequest({
          url,
          method,
          body: JSON.stringify(body),
          token: staleAdminToken,
          sessionId: adminSessionId,
          thumbprint: adminKey.thumbprint,
          privateKey: adminKey.privateKey,
        }),
        env
      );
      assert.equal(staleRes.status, 403, `Expected 403 REAUTH_REQUIRED on ${method} ${url}`);
      assert.equal(((await staleRes.json()) as { code: string }).code, 'REAUTH_REQUIRED');
    }

    // Fresh signed admin reset invalidates old device and allows replacement with new code
    const resetRes = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/admin/devices/reset',
        method: 'POST',
        body: JSON.stringify({ email: 'student.a@example.com', reason: 'Laptop replaced' }),
        token: adminToken,
        sessionId: adminSessionId,
        thumbprint: adminKey.thumbprint,
        privateKey: adminKey.privateKey,
      }),
      env
    );
    assert.equal(resetRes.status, 200);

    const afterResetOldKey = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/course/lessons',
        token: studentToken,
        sessionId: session2,
        thumbprint: deviceA.thumbprint,
        privateKey: deviceA.privateKey,
      }),
      env
    );
    assert.equal(afterResetOldKey.status, 403);

    // New device registers successfully with new code
    const code2 = await issueEnrollmentCode(
      env,
      adminToken,
      adminKey,
      adminSessionId,
      'student.a@example.com'
    );
    const enrollB = await enrollDevice(env, studentToken, deviceB, code2);
    assert.equal(enrollB.status, 200);
    const { sessionId: sessionB } = (await enrollB.json()) as { sessionId: string };

    // UNSIGNED / SECOND-DEVICE logout attempt MUST fail & MUST NOT kill active session!
    const unsignedLogout = await worker.fetch(
      new Request('https://engi.example.com/api/device/logout', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${studentToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ sessionId: '' }),
      }),
      env
    );
    assert.equal(unsignedLogout.status, 401);

    // Signed logout with EMPTY sessionId MUST fail (400) & preserve active session
    const emptyLogout = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/device/logout',
        method: 'POST',
        body: JSON.stringify({ sessionId: '' }),
        token: studentToken,
        sessionId: sessionB,
        thumbprint: deviceB.thumbprint,
        privateKey: deviceB.privateKey,
      }),
      env
    );
    assert.equal(emptyLogout.status, 400);

    // Signed logout with WRONG sessionId MUST fail (403) & preserve active session
    const wrongSessionLogout = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/device/logout',
        method: 'POST',
        body: JSON.stringify({ sessionId: session1 }),
        token: studentToken,
        sessionId: sessionB,
        thumbprint: deviceB.thumbprint,
        privateKey: deviceB.privateKey,
      }),
      env
    );
    assert.equal(wrongSessionLogout.status, 403);

    // Verify legitimate active session STILL works after all those blocked logout attacks!
    const stillAlive = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/course/lessons',
        token: studentToken,
        sessionId: sessionB,
        thumbprint: deviceB.thumbprint,
        privateKey: deviceB.privateKey,
      }),
      env
    );
    assert.equal(stillAlive.status, 200);

    // Legitimate signed logout from registered device invalidates session immediately
    const logoutNonce = generateSecureNonce(18);
    const logoutRes = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/device/logout',
        method: 'POST',
        body: JSON.stringify({ sessionId: sessionB }),
        token: studentToken,
        sessionId: sessionB,
        thumbprint: deviceB.thumbprint,
        privateKey: deviceB.privateKey,
        nonce: logoutNonce,
      }),
      env
    );
    assert.equal(logoutRes.status, 200);

    // Replayed logout proof rejected
    const replayLogout = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/device/logout',
        method: 'POST',
        body: JSON.stringify({ sessionId: sessionB }),
        token: studentToken,
        sessionId: sessionB,
        thumbprint: deviceB.thumbprint,
        privateKey: deviceB.privateKey,
        nonce: logoutNonce,
      }),
      env
    );
    assert.equal(replayLogout.status, 401);

    const afterLogout = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/course/lessons',
        token: studentToken,
        sessionId: sessionB,
        thumbprint: deviceB.thumbprint,
        privateKey: deviceB.privateKey,
      }),
      env
    );
    assert.equal(afterLogout.status, 401);

    // Audit log preserves reset + enrollment + logout events
    const auditRes = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/admin/devices/audit?email=student.a@example.com',
        token: adminToken,
        sessionId: adminSessionId,
        thumbprint: adminKey.thumbprint,
        privateKey: adminKey.privateKey,
      }),
      env
    );
    assert.equal(auditRes.status, 200);
    const auditData = (await auditRes.json()) as { auditLog: Array<{ eventType: string }> };
    assert.ok(auditData.auditLog.length >= 3);

    // Valid signed DELETE /api/admin/allowlist with fresh auth succeeds (no nonce double-consumption)
    const deleteAllowlistRes = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/admin/allowlist',
        method: 'DELETE',
        body: JSON.stringify({ email: 'student.a@example.com' }),
        token: adminToken,
        sessionId: adminSessionId,
        thumbprint: adminKey.thumbprint,
        privateKey: adminKey.privateKey,
      }),
      env
    );
    assert.equal(deleteAllowlistRes.status, 200);
    assert.equal(((await deleteAllowlistRes.json()) as { action: string }).action, 'revoked');

    // Restoring a revoked email with stale auth fails with REAUTH_REQUIRED
    const restoreStaleRes = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/admin/allowlist',
        method: 'POST',
        body: JSON.stringify({ email: 'student.a@example.com' }),
        token: staleAdminToken,
        sessionId: adminSessionId,
        thumbprint: adminKey.thumbprint,
        privateKey: adminKey.privateKey,
      }),
      env
    );
    assert.equal(restoreStaleRes.status, 403);
    assert.equal(((await restoreStaleRes.json()) as { code: string }).code, 'REAUTH_REQUIRED');

    // Restoring with fresh auth succeeds
    const restoreFreshRes = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/admin/allowlist',
        method: 'POST',
        body: JSON.stringify({ email: 'student.a@example.com' }),
        token: adminToken,
        sessionId: adminSessionId,
        thumbprint: adminKey.thumbprint,
        privateKey: adminKey.privateKey,
      }),
      env
    );
    assert.equal(restoreFreshRes.status, 200);
  });

  it('fails closed on invalid enforcement config, DO exceptions, and enforces admin bootstrap & pre-UID code anti-replay', async () => {
    const { env, kv, rsaKey, approve, studentToken, adminToken, staleAdminToken } =
      await setupEnv('enforce', true);

    // Invalid DEVICE_ENFORCEMENT_MODE fails closed with 503 on health and protected routes
    const badModeEnv = { ...env, DEVICE_ENFORCEMENT_MODE: 'enforc' };
    const badHealth = await worker.fetch(new Request('https://engi.example.com/api/health'), badModeEnv);
    assert.equal(badHealth.status, 503);
    assert.equal(((await badHealth.json()) as { configValid: boolean }).configValid, false);

    const badCourse = await worker.fetch(
      new Request('https://engi.example.com/api/course/bundle', {
        headers: { authorization: `Bearer ${studentToken}` },
      }),
      badModeEnv
    );
    assert.equal(badCourse.status, 503);

    // Invalid REQUIRE_ENROLLMENT_CODE fails closed
    const badBool = await worker.fetch(
      new Request('https://engi.example.com/api/health'),
      { ...env, REQUIRE_ENROLLMENT_CODE: 'maybe' }
    );
    assert.equal(badBool.status, 503);

    // Missing STUDENT_DEVICE_DO in enforce mode fails closed
    const noDo = await worker.fetch(
      new Request('https://engi.example.com/api/course/bundle', {
        headers: { authorization: `Bearer ${studentToken}` },
      }),
      { ...env, STUDENT_DEVICE_DO: undefined }
    );
    assert.equal(noDo.status, 503);

    // Throwing DO stub returns clean structured 503 (never uncaught error or fail-open)
    const crashingEnv = {
      ...env,
      STUDENT_DEVICE_DO: {
        idFromName: (name: string) => ({ toString: () => name }),
        get: () => ({
          fetch: async () => {
            throw new Error('SQLite temporarily unavailable');
          },
        }),
      },
    };
    const crashRes = await worker.fetch(
      new Request('https://engi.example.com/api/course/bundle', {
        headers: { authorization: `Bearer ${studentToken}` },
      }),
      crashingEnv
    );
    assert.equal(crashRes.status, 503);
    assert.equal(((await crashRes.json()) as { code: string }).code, 'DEVICE_SERVICE_UNAVAILABLE');

    // Admin bootstrap security: rejects student, rejects wrong secret, rejects stale admin, succeeds once for allowlisted fresh admin
    const studentKey = await generateDeviceKeyPair();
    const studentBootstrapAttempt = await enrollDevice(
      env,
      studentToken,
      studentKey,
      undefined,
      'uid-student-a',
      'test-bootstrap-secret-999'
    );
    assert.equal(studentBootstrapAttempt.status, 403);

    const adminKey = await generateDeviceKeyPair();
    const wrongBootstrap = await enrollDevice(
      env,
      adminToken,
      adminKey,
      undefined,
      'uid-admin',
      'wrong-secret'
    );
    assert.equal(wrongBootstrap.status, 403);

    const staleBootstrap = await enrollDevice(
      env,
      staleAdminToken,
      adminKey,
      undefined,
      'uid-admin',
      'test-bootstrap-secret-999'
    );
    assert.equal(staleBootstrap.status, 403);

    const okBootstrap = await enrollDevice(
      env,
      adminToken,
      adminKey,
      undefined,
      'uid-admin',
      'test-bootstrap-secret-999'
    );
    assert.equal(okBootstrap.status, 200);
    const { sessionId: adminSessionId } = (await okBootstrap.json()) as { sessionId: string };

    // Second device attempting admin bootstrap while registered is blocked (409)
    const adminKey2 = await generateDeviceKeyPair();
    const reuseBootstrap = await enrollDevice(
      env,
      adminToken,
      adminKey2,
      undefined,
      'uid-admin',
      'test-bootstrap-secret-999'
    );
    assert.equal(reuseBootstrap.status, 409);

    // Pre-UID KV pending code sync + replay guard (use a brand-new student email that has NEVER signed in)
    const preloginEmail = 'prelogin.student@example.com';
    const preloginUid = 'uid-prelogin-student';
    await approve(preloginEmail);
    const preloginEnv: TestWorkerEnv = env;
    const preloginToken = await signJwt(rsaKey, {
      sub: preloginUid,
      email: preloginEmail,
      email_verified: true,
    });

    const preCodeRes = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/admin/devices/issue-code',
        method: 'POST',
        body: JSON.stringify({ email: preloginEmail }),
        token: adminToken,
        sessionId: adminSessionId,
        thumbprint: adminKey.thumbprint,
        privateKey: adminKey.privateKey,
      }),
      preloginEnv
    );
    assert.equal(preCodeRes.status, 200);
    const preCodeData = (await preCodeRes.json()) as { enrollmentCode: string; storedIn: string };
    assert.equal(preCodeData.storedIn, 'pending_pre_login_kv');
    assert.ok(kv.raw.has(`pending_enroll_code:${preloginEmail}`));

    // Student signs in -> pre-UID code promoted to DO and deleted from KV
    const preCodeKvRaw = kv.raw.get(`pending_enroll_code:${preloginEmail}`);
    assert.ok(preCodeKvRaw);
    const sessSync = await worker.fetch(
      new Request('https://engi.example.com/api/auth/session', {
        headers: { authorization: `Bearer ${preloginToken}` },
      }),
      preloginEnv
    );
    assert.equal(sessSync.status, 200);
    assert.equal(kv.raw.has(`pending_enroll_code:${preloginEmail}`), false);

    // Student enrolls cleanly using promoted code
    const preloginKey = await generateDeviceKeyPair();
    const enrolled = await enrollDevice(
      preloginEnv,
      preloginToken,
      preloginKey,
      preCodeData.enrollmentCode,
      preloginUid
    );
    assert.equal(enrolled.status, 200);

    // Admin resets device, then stale KV copy of the already-consumed code is re-injected -> replay MUST fail
    const resetRes2 = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/admin/devices/reset',
        method: 'POST',
        body: JSON.stringify({ email: preloginEmail, reason: 'Replay check' }),
        token: adminToken,
        sessionId: adminSessionId,
        thumbprint: adminKey.thumbprint,
        privateKey: adminKey.privateKey,
      }),
      preloginEnv
    );
    assert.equal(resetRes2.status, 200);
    kv.raw.set(`pending_enroll_code:${preloginEmail}`, preCodeKvRaw);
    const replayPreCode = await enrollDevice(
      preloginEnv,
      preloginToken,
      await generateDeviceKeyPair(),
      preCodeData.enrollmentCode,
      preloginUid
    );
    assert.equal(replayPreCode.status, 403);

    // Admin endpoints enforce device check even in OBSERVE mode
    const obs = await setupEnv('observe', true);
    const obsAdminBlocked = await worker.fetch(
      new Request('https://engi.example.com/api/admin/devices', {
        headers: { authorization: `Bearer ${obs.adminToken}` },
      }),
      obs.env
    );
    assert.equal(obsAdminBlocked.status, 403);
    assert.equal(((await obsAdminBlocked.json()) as { code: string }).code, 'DEVICE_NOT_REGISTERED');
  });

  it('supports safe rollout modes: observe allows unregistered, off bypasses device check without losing auth', async () => {
    const observe = await setupEnv('observe', false);
    const resObserve = await worker.fetch(
      new Request('https://engi.example.com/api/course/bundle', {
        headers: { authorization: `Bearer ${observe.studentToken}` },
      }),
      observe.env
    );
    assert.equal(resObserve.status, 200);

    const off = await setupEnv('off', true);
    const resOffNoToken = await worker.fetch(
      new Request('https://engi.example.com/api/course/bundle'),
      off.env
    );
    assert.equal(resOffNoToken.status, 401);

    const resOffAuthed = await worker.fetch(
      new Request('https://engi.example.com/api/course/bundle', {
        headers: { authorization: `Bearer ${off.studentToken}` },
      }),
      off.env
    );
    assert.equal(resOffAuthed.status, 200);
  });

  it('blocks unauthenticated access to every protected content API and PDF', async () => {
    const { env } = await setupEnv('enforce', true);
    for (const p of [
      '/api/course/bundle',
      '/api/course/lessons',
      '/api/course/lessons/1',
      '/api/course/question-banks',
      '/api/course/mocks',
      '/api/course/mocks/mock-1',
      '/api/course/vocabulary',
      '/api/course/knowledge-base',
      '/api/course/reference-library',
      '/assets/aistudio/faqs_390712b9.pdf',
    ]) {
      const res = await worker.fetch(new Request(`https://engi.example.com${p}`), env);
      assert.equal(res.status, 401, `Expected 401 for unauthenticated ${p}`);
      assert.equal(res.headers.get('cache-control'), 'private, no-store');
    }
  });

  it('executes StudentDeviceDO SQLite persistence cleanly for enroll, verify, logout, and reset', async () => {
    const dbs: DatabaseSync[] = [];
    const instances = new Map<string, StudentDeviceDO>();
    const getSqliteDo = (name: string) => {
      let inst = instances.get(name);
      if (!inst) {
        const db = new DatabaseSync(':memory:');
        dbs.push(db);
        const sqlAdapter = {
          exec(query: string, ...bindings: unknown[]) {
            if (bindings.length === 0) {
              if (/^\s*SELECT/i.test(query)) {
                const rows = db.prepare(query).all() as Array<Record<string, unknown>>;
                return { toArray: () => rows };
              }
              db.exec(query);
              return { toArray: () => [] };
            }
            const stmt = db.prepare(query);
            const params = bindings as Array<string | number | bigint | null | Uint8Array>;
            if (/^\s*SELECT/i.test(query)) {
              const rows = stmt.all(...params) as Array<Record<string, unknown>>;
              return { toArray: () => rows };
            }
            stmt.run(...params);
            return { toArray: () => [] };
          },
        };
        inst = new StudentDeviceDO({ storage: { sql: sqlAdapter } });
        instances.set(name, inst);
      }
      return inst;
    };

    const doEnv = await setupEnv('enforce', true);
    const sqliteEnv: TestWorkerEnv = {
      ...doEnv.env,
      STUDENT_DEVICE_DO: {
        idFromName: (name: string) => ({ toString: () => name }),
        get: (id: { toString(): string }) => ({
          fetch: (input: RequestInfo | URL, init?: RequestInit) =>
            getSqliteDo(id.toString()).fetch(
              input instanceof Request ? input : new Request(String(input), init)
            ),
        }),
      },
    };

    // Bootstrap admin and run a student enroll -> verify -> logout -> reset flow against real SQLite
    const { adminKey, adminSessionId } = await bootstrapAdminDevice(sqliteEnv, doEnv.adminToken);
    const code = await issueEnrollmentCode(
      sqliteEnv,
      doEnv.adminToken,
      adminKey,
      adminSessionId,
      'student.a@example.com'
    );
    const studentKey = await generateDeviceKeyPair();
    const enrollRes = await enrollDevice(sqliteEnv, doEnv.studentToken, studentKey, code);
    assert.equal(enrollRes.status, 200);
    const { sessionId } = (await enrollRes.json()) as { sessionId: string };

    const protectedRes = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/course/lessons',
        token: doEnv.studentToken,
        sessionId,
        thumbprint: studentKey.thumbprint,
        privateKey: studentKey.privateKey,
      }),
      sqliteEnv
    );
    assert.equal(protectedRes.status, 200);

    const logoutRes = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/device/logout',
        method: 'POST',
        body: JSON.stringify({ sessionId }),
        token: doEnv.studentToken,
        sessionId,
        thumbprint: studentKey.thumbprint,
        privateKey: studentKey.privateKey,
      }),
      sqliteEnv
    );
    assert.equal(logoutRes.status, 200);

    const resetRes = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/admin/devices/reset',
        method: 'POST',
        body: JSON.stringify({ email: 'student.a@example.com', reason: 'SQLite reset test' }),
        token: doEnv.adminToken,
        sessionId: adminSessionId,
        thumbprint: adminKey.thumbprint,
        privateKey: adminKey.privateKey,
      }),
      sqliteEnv
    );
    assert.equal(resetRes.status, 200);
    for (const db of dbs) db.close();
  });

  it('keeps premium content out of dist/assets/*.js and keeps /api and .pdf out of dist/sw.js (when built)', () => {
    const distDir = path.resolve(process.cwd(), 'dist');
    const assetsDir = path.join(distDir, 'assets');
    if (!fs.existsSync(assetsDir)) return; // skipped until build runs

    const jsFiles = fs.readdirSync(assetsDir).filter((f) => f.endsWith('.js'));
    const combinedJs = jsFiles.map((f) => fs.readFileSync(path.join(assetsDir, f), 'utf8')).join('\n');

    // Strings that live exclusively in server-delivered protected content modules
    assert.equal(combinedJs.includes('wp4-frm-1'), true); // prompt ID selector string in UI is fine
    assert.equal(combinedJs.includes('rp4-set-1'), false);
    assert.equal(combinedJs.includes('Official B2 Threshold Breakdown'), false);
    assert.equal(combinedJs.includes('ENGI-DEMO-2026'), false);
    assert.equal(combinedJs.includes('ICAP-ECS-TRIAL'), false);
    assert.equal(combinedJs.includes('ADMIN_API_SECRET'), false);
    assert.equal(combinedJs.includes('ADMIN_BOOTSTRAP_SECRET'), false);
    assert.equal(combinedJs.includes('ADMIN_BOOTSTRAP_EXPIRES_AT'), false);
    assert.equal(combinedJs.includes('test-bootstrap-secret-999'), false);

    // Check actual protected dataset values are NEVER bundled in browser JS
    const bundle = getProtectedCourseBundle();
    const leakedVocab = bundle.vocabulary.filter(
      (v) => typeof v.definition === 'string' && v.definition.length > 25 && combinedJs.includes(v.definition)
    );
    const leakedLessons = bundle.lessons.filter(
      (l) =>
        typeof l.objectives?.[0] === 'string' &&
        l.objectives[0].length > 25 &&
        combinedJs.includes(l.objectives[0])
    );
    const leakedKb = bundle.knowledgeBaseArticles.filter(
      (k) => typeof k.summary === 'string' && k.summary.length > 25 && combinedJs.includes(k.summary)
    );
    assert.equal(leakedVocab.length, 0, 'Protected vocabulary definitions leaked into dist/assets/*.js');
    assert.equal(leakedLessons.length, 0, 'Protected lesson objectives leaked into dist/assets/*.js');
    assert.equal(leakedKb.length, 0, 'Protected KB summaries leaked into dist/assets/*.js');

    const swPath = path.join(distDir, 'sw.js');
    if (fs.existsSync(swPath)) {
      const swContent = fs.readFileSync(swPath, 'utf8');
      assert.equal(swContent.includes('.pdf'), false);
      assert.equal(swContent.includes('assets/aistudio'), false);
    }
  });

  it('enforces REQUIRE_ADMIN_DEVICE=true independently when student DEVICE_ENFORCEMENT_MODE is off or observe, and fails closed on invalid value', async () => {
    for (const studentMode of ['off', 'observe'] as const) {
      const { env, studentToken, adminToken } = await setupEnv(studentMode, true);

      // Health explicitly reports requireAdminDevice: true
      const healthRes = await worker.fetch(new Request('https://engi.example.com/api/health'), env);
      assert.equal(healthRes.status, 200);
      const healthData = (await healthRes.json()) as {
        requireAdminDevice: boolean;
        deviceEnforcementMode: string;
        adminBootstrapEnabled: boolean;
      };
      assert.equal(healthData.requireAdminDevice, true);
      assert.equal(healthData.deviceEnforcementMode, studentMode);
      assert.equal(healthData.adminBootstrapEnabled, true);

      // Students continue studying without disruption in off/observe mode
      const studentRes = await worker.fetch(
        new Request('https://engi.example.com/api/course/bundle', {
          headers: { authorization: `Bearer ${studentToken}` },
        }),
        env
      );
      assert.equal(studentRes.status, 200);

      // Unregistered admin MUST still be blocked on /api/admin/* even when student mode is "off" or "observe"
      const adminBlocked = await worker.fetch(
        new Request('https://engi.example.com/api/admin/devices', {
          headers: { authorization: `Bearer ${adminToken}` },
        }),
        env
      );
      assert.equal(adminBlocked.status, 403);
      assert.equal(((await adminBlocked.json()) as { code: string }).code, 'DEVICE_NOT_REGISTERED');

      // Admin session check reports deviceRegistered=false and requires registration
      const adminSession = await worker.fetch(
        new Request('https://engi.example.com/api/auth/session', {
          headers: { authorization: `Bearer ${adminToken}` },
        }),
        env
      );
      assert.equal(adminSession.status, 200);
      const adminSessionData = (await adminSession.json()) as {
        requireAdminDevice: boolean;
        device: { hasRegisteredDevice: boolean } | null;
      };
      assert.equal(adminSessionData.requireAdminDevice, true);
      assert.equal(adminSessionData.device?.hasRegisteredDevice, false);

      // Bootstrap admin device and verify unsigned logout for admin is rejected even in student mode "off"
      const { adminKey, adminSessionId } = await bootstrapAdminDevice(env, adminToken);
      const unsignedAdminLogout = await worker.fetch(
        new Request('https://engi.example.com/api/device/logout', {
          method: 'POST',
          headers: {
            authorization: `Bearer ${adminToken}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({ sessionId: adminSessionId }),
        }),
        env
      );
      assert.equal(unsignedAdminLogout.status, 401);

      // Signed admin logout succeeds
      const signedAdminLogout = await worker.fetch(
        await makeSignedRequest({
          url: 'https://engi.example.com/api/device/logout',
          method: 'POST',
          body: JSON.stringify({ sessionId: adminSessionId }),
          token: adminToken,
          sessionId: adminSessionId,
          thumbprint: adminKey.thumbprint,
          privateKey: adminKey.privateKey,
        }),
        env
      );
      assert.equal(signedAdminLogout.status, 200);
    }

    // Invalid REQUIRE_ADMIN_DEVICE fails closed (503)
    const { env: invalidEnv } = await setupEnv('observe', true);
    const badAdminFlag = await worker.fetch(new Request('https://engi.example.com/api/health'), {
      ...invalidEnv,
      REQUIRE_ADMIN_DEVICE: 'sometimes',
    });
    assert.equal(badAdminFlag.status, 503);
    assert.equal(((await badAdminFlag.json()) as { configValid: boolean }).configValid, false);

    // Missing STUDENT_DEVICE_DO while REQUIRE_ADMIN_DEVICE=true fails closed even in student mode "off"
    const { env: noDoEnv } = await setupEnv('off', false);
    const noDoHealth = await worker.fetch(new Request('https://engi.example.com/api/health'), {
      ...noDoEnv,
      STUDENT_DEVICE_DO: undefined,
    });
    assert.equal(noDoHealth.status, 503);
    assert.equal(((await noDoHealth.json()) as { configValid: boolean }).configValid, false);
  });

  it('requires recent auth (<=15m) on ALL POST /api/admin/allowlist writes (single and bulk)', async () => {
    const { env, adminToken, staleAdminToken } = await setupEnv('enforce', true);
    const { adminKey, adminSessionId } = await bootstrapAdminDevice(env, adminToken);

    // Single new student POST with stale auth MUST fail with 403 REAUTH_REQUIRED
    const staleSingle = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/admin/allowlist',
        method: 'POST',
        body: JSON.stringify({ email: 'brandnew.single@example.com', fullName: 'Single New' }),
        token: staleAdminToken,
        sessionId: adminSessionId,
        thumbprint: adminKey.thumbprint,
        privateKey: adminKey.privateKey,
      }),
      env
    );
    assert.equal(staleSingle.status, 403);
    assert.equal(((await staleSingle.json()) as { code: string }).code, 'REAUTH_REQUIRED');

    // Bulk POST with stale auth MUST fail with 403 REAUTH_REQUIRED
    const staleBulk = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/admin/allowlist',
        method: 'POST',
        body: JSON.stringify({
          emails: ['bulk.one@example.com', 'bulk.two@example.com'],
        }),
        token: staleAdminToken,
        sessionId: adminSessionId,
        thumbprint: adminKey.thumbprint,
        privateKey: adminKey.privateKey,
      }),
      env
    );
    assert.equal(staleBulk.status, 403);
    assert.equal(((await staleBulk.json()) as { code: string }).code, 'REAUTH_REQUIRED');

    // Fresh auth succeeds for single AND bulk
    const freshSingle = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/admin/allowlist',
        method: 'POST',
        body: JSON.stringify({ email: 'brandnew.single@example.com', fullName: 'Single New' }),
        token: adminToken,
        sessionId: adminSessionId,
        thumbprint: adminKey.thumbprint,
        privateKey: adminKey.privateKey,
      }),
      env
    );
    assert.equal(freshSingle.status, 200);

    const freshBulk = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/admin/allowlist',
        method: 'POST',
        body: JSON.stringify({
          emails: ['bulk.one@example.com', 'bulk.two@example.com'],
        }),
        token: adminToken,
        sessionId: adminSessionId,
        thumbprint: adminKey.thumbprint,
        privateKey: adminKey.privateKey,
      }),
      env
    );
    assert.equal(freshBulk.status, 200);
    const bulkBody = (await freshBulk.json()) as { count: number; entries: Array<{ email: string }> };
    assert.equal(bulkBody.count, 2);
    assert.equal(bulkBody.entries.length, 2);

    // GET /api/admin/allowlist still loads cleanly with stale auth (reads do not force password modal)
    const staleGet = await worker.fetch(
      await makeSignedRequest({
        url: 'https://engi.example.com/api/admin/allowlist',
        method: 'GET',
        token: staleAdminToken,
        sessionId: adminSessionId,
        thumbprint: adminKey.thumbprint,
        privateKey: adminKey.privateKey,
      }),
      env
    );
    assert.equal(staleGet.status, 200);
  });

  it('enforces ADMIN_BOOTSTRAP_EXPIRES_AT and rate-limits concurrent guesses BEFORE secret comparison without logging secrets', async () => {
    // 1. Missing expiry fails closed with 403 BOOTSTRAP_EXPIRED
    const missingExpiry = await setupEnv('enforce', true);
    missingExpiry.env.ADMIN_BOOTSTRAP_EXPIRES_AT = undefined;
    const missingRes = await enrollDevice(
      missingExpiry.env,
      missingExpiry.adminToken,
      await generateDeviceKeyPair(),
      undefined,
      'uid-admin',
      'test-bootstrap-secret-999'
    );
    assert.equal(missingRes.status, 403);
    assert.equal(((await missingRes.json()) as { code: string }).code, 'BOOTSTRAP_EXPIRED');

    // 2. Past expiry fails closed with 403 BOOTSTRAP_EXPIRED
    const pastExpiry = await setupEnv('enforce', true);
    pastExpiry.env.ADMIN_BOOTSTRAP_EXPIRES_AT = new Date(Date.now() - 60_000).toISOString();
    const pastRes = await enrollDevice(
      pastExpiry.env,
      pastExpiry.adminToken,
      await generateDeviceKeyPair(),
      undefined,
      'uid-admin',
      'test-bootstrap-secret-999'
    );
    assert.equal(pastRes.status, 403);
    assert.equal(((await pastRes.json()) as { code: string }).code, 'BOOTSTRAP_EXPIRED');

    // 3. Invalid expiry format fails closed with 403 BOOTSTRAP_EXPIRED
    const invalidExpiry = await setupEnv('enforce', true);
    invalidExpiry.env.ADMIN_BOOTSTRAP_EXPIRES_AT = 'not-a-date';
    const invalidRes = await enrollDevice(
      invalidExpiry.env,
      invalidExpiry.adminToken,
      await generateDeviceKeyPair(),
      undefined,
      'uid-admin',
      'test-bootstrap-secret-999'
    );
    assert.equal(invalidRes.status, 403);
    assert.equal(((await invalidRes.json()) as { code: string }).code, 'BOOTSTRAP_EXPIRED');

    // 4. Pre-comparison concurrent rate limit: 7 concurrent wrong guesses -> max 5 reach comparison (403), remaining blocked (429)
    const rateEnv = await setupEnv('enforce', true);
    const adminKey = await generateDeviceKeyPair();
    const wrongGuesses = Array.from({ length: 7 }, (_, i) => `wrong-guess-secret-canary-${i}`);
    const concurrentResults = await Promise.all(
      wrongGuesses.map((guess) =>
        enrollDevice(rateEnv.env, rateEnv.adminToken, adminKey, undefined, 'uid-admin', guess)
      )
    );
    const statusCounts = concurrentResults.reduce<Record<number, number>>((acc, r) => {
      acc[r.status] = (acc[r.status] || 0) + 1;
      return acc;
    }, {});
    assert.equal(statusCounts[403], 5, `Expected 5 attempts to return 403, got ${JSON.stringify(statusCounts)}`);
    assert.equal(statusCounts[429], 2, `Expected 2 concurrent excess attempts to return 429, got ${JSON.stringify(statusCounts)}`);

    // 5. Even the CORRECT bootstrap secret is blocked with 429 once the persistent DO limit is exhausted
    const correctAfterLimit = await enrollDevice(
      rateEnv.env,
      rateEnv.adminToken,
      adminKey,
      undefined,
      'uid-admin',
      'test-bootstrap-secret-999'
    );
    assert.equal(correctAfterLimit.status, 429);
    assert.equal(((await correctAfterLimit.json()) as { code: string }).code, 'RATE_LIMITED');

    // 6. Inspect DO audit log directly: contains failure/rate-limit events and NEVER contains any submitted secret or real secret
    const doStub = rateEnv.env.STUDENT_DEVICE_DO!.get(rateEnv.env.STUDENT_DEVICE_DO!.idFromName('uid-admin'));
    const auditRes = await doStub.fetch(new Request('https://do.local/status?uid=uid-admin'));
    assert.equal(auditRes.status, 200);
    const auditJson = await auditRes.text();
    assert.equal(auditJson.includes('test-bootstrap-secret-999'), false);
    for (const guess of wrongGuesses) {
      assert.equal(auditJson.includes(guess), false, `Audit log leaked submitted secret guess ${guess}`);
    }
    const parsedAudit = JSON.parse(auditJson) as { auditLog: Array<{ eventType: string }> };
    const eventTypes = new Set(parsedAudit.auditLog.map((e) => e.eventType));
    assert.ok(eventTypes.has('admin_bootstrap_failed'), 'Expected admin_bootstrap_failed audit event');
    assert.ok(eventTypes.has('admin_bootstrap_rate_limited'), 'Expected admin_bootstrap_rate_limited audit event');

    // 7. Sequential expiry check: even an expired bootstrap attempt consumes the counter before comparing
    const expiredFlood = await setupEnv('enforce', true);
    expiredFlood.env.ADMIN_BOOTSTRAP_EXPIRES_AT = new Date(Date.now() - 60_000).toISOString();
    const expiredKey = await generateDeviceKeyPair();
    for (let i = 0; i < 5; i += 1) {
      const res = await enrollDevice(
        expiredFlood.env,
        expiredFlood.adminToken,
        expiredKey,
        undefined,
        'uid-admin',
        `expired-guess-${i}`
      );
      assert.equal(res.status, 403);
    }
    const expiredLocked = await enrollDevice(
      expiredFlood.env,
      expiredFlood.adminToken,
      expiredKey,
      undefined,
      'uid-admin',
      'test-bootstrap-secret-999'
    );
    assert.equal(expiredLocked.status, 429);
  });
});
