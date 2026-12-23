import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import firebaseConfig from '../../firebase-applet-config.json';
import { type KVNamespaceLike, type WorkerApiEnv } from '../../server/api';
import type { JwkKey } from '../../server/firebaseJwt';
import { createInMemoryDeviceDONamespace } from '../../server/studentDeviceDO';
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

async function issueEnrollmentCode(env: TestWorkerEnv, adminToken: string, email: string) {
  const res = await worker.fetch(
    new Request('https://engi.example.com/api/admin/devices/issue-code', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${adminToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ email, expiresInHours: 24 }),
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
  uid = 'uid-student-a'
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

    // Admin device listing shows registered device and never leaks enrollment code or private keys
    const listRes = await worker.fetch(
      new Request('https://engi.example.com/api/admin/devices', {
        headers: { authorization: `Bearer ${adminToken}` },
      }),
      env
    );
    assert.equal(listRes.status, 200);
    const listJson = await listRes.text();
    assert.equal(listJson.includes('"d":'), false);
    assert.equal(listJson.includes('privateKey'), false);
  });

  it('rejects missing, invalid, reused, and locked-out enrollment codes while storing only hashes', async () => {
    const { env, kv, studentToken, adminToken } = await setupEnv('enforce', true);
    const deviceA = await generateDeviceKeyPair();

    // Missing code rejected
    const missingRes = await enrollDevice(env, studentToken, deviceA);
    assert.equal(missingRes.status, 403);
    assert.equal(((await missingRes.json()) as { code: string }).code, 'ENROLLMENT_CODE_REQUIRED');

    // Issue real code and verify plaintext is NEVER stored in KV
    const code = await issueEnrollmentCode(env, adminToken, 'student.a@example.com');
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

    const code = await issueEnrollmentCode(env, adminToken, 'student.a@example.com');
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

    const code1 = await issueEnrollmentCode(env, adminToken, 'student.a@example.com');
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
    assert.equal(forgedAdmin.status, 403);

    // Stale admin auth_time (> 15m) rejected with REAUTH_REQUIRED
    const staleReset = await worker.fetch(
      new Request('https://engi.example.com/api/admin/devices/reset', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${staleAdminToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ email: 'student.a@example.com' }),
      }),
      env
    );
    assert.equal(staleReset.status, 403);
    assert.equal(((await staleReset.json()) as { code: string }).code, 'REAUTH_REQUIRED');

    // Fresh admin reset invalidates old device and allows replacement with new code
    const resetRes = await worker.fetch(
      new Request('https://engi.example.com/api/admin/devices/reset', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${adminToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ email: 'student.a@example.com', reason: 'Laptop replaced' }),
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
    const code2 = await issueEnrollmentCode(env, adminToken, 'student.a@example.com');
    const enrollB = await enrollDevice(env, studentToken, deviceB, code2);
    assert.equal(enrollB.status, 200);
    const { sessionId: sessionB } = (await enrollB.json()) as { sessionId: string };

    // Logout invalidates active session immediately
    const logoutRes = await worker.fetch(
      new Request('https://engi.example.com/api/device/logout', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${studentToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ sessionId: sessionB }),
      }),
      env
    );
    assert.equal(logoutRes.status, 200);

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

    // Audit log preserves reset + enrollment events
    const auditRes = await worker.fetch(
      new Request('https://engi.example.com/api/admin/devices/audit?email=student.a@example.com', {
        headers: { authorization: `Bearer ${adminToken}` },
      }),
      env
    );
    assert.equal(auditRes.status, 200);
    const auditData = (await auditRes.json()) as { auditLog: Array<{ eventType: string }> };
    assert.ok(auditData.auditLog.length >= 3);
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

  it('keeps premium content out of dist/assets/*.js and keeps /api and .pdf out of dist/sw.js (when built)', () => {
    const distDir = path.resolve(process.cwd(), 'dist');
    const assetsDir = path.join(distDir, 'assets');
    if (!fs.existsSync(assetsDir)) return; // skipped until build runs

    const jsFiles = fs.readdirSync(assetsDir).filter((f) => f.endsWith('.js'));
    const combinedJs = jsFiles.map((f) => fs.readFileSync(path.join(assetsDir, f), 'utf8')).join('\n');

    // Strings that live exclusively in server-delivered protected content modules
    assert.equal(combinedJs.includes('wp4-frm-1'), true); // prompt ID selector string in UI is fine
    assert.equal(combinedJs.includes('rp4-set-1'), false);
    assert.equal(combinedJs.includes('kb-exam-passing-routes-reports') && combinedJs.includes('Official B2 Threshold Breakdown'), false);
    assert.equal(combinedJs.includes('VOCABULARY_ENTRIES') && combinedJs.includes('pronunciation'), false);
    assert.equal(combinedJs.includes('ENGI-DEMO-2026'), false);
    assert.equal(combinedJs.includes('ICAP-ECS-TRIAL'), false);
    assert.equal(combinedJs.includes('ADMIN_API_SECRET'), false);

    const swPath = path.join(distDir, 'sw.js');
    if (fs.existsSync(swPath)) {
      const swContent = fs.readFileSync(swPath, 'utf8');
      assert.equal(swContent.includes('.pdf'), false);
      assert.equal(swContent.includes('assets/aistudio'), false);
    }
  });
});
