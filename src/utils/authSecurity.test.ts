import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import firebaseConfig from '../../firebase-applet-config.json';
import { handleApiRequest, type KVNamespaceLike, type WorkerApiEnv } from '../../server/api';
import {
  FirebaseTokenVerificationError,
  verifyFirebaseIdToken,
  type JwkKey,
} from '../../server/firebaseJwt';
import worker from '../worker';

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

async function generateRsaFixture(kid = 'firebase-kid-1') {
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

async function signTestJwt(
  privateKey: CryptoKey,
  claimsPatch: Record<string, unknown> = {},
  headerPatch: Record<string, unknown> = {}
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const projectId = firebaseConfig.projectId;
  const header = {
    alg: 'RS256',
    kid: 'firebase-kid-1',
    typ: 'JWT',
    ...headerPatch,
  };
  const payload = {
    iss: `https://securetoken.google.com/${projectId}`,
    aud: projectId,
    sub: 'uid-student-1',
    email: 'approved.student@example.com',
    email_verified: true,
    name: 'Approved Student',
    iat: now - 30,
    exp: now + 3600,
    auth_time: now - 30,
    ...claimsPatch,
  };
  const h = toBase64Url(JSON.stringify(header));
  const p = toBase64Url(JSON.stringify(payload));
  const sig = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    privateKey,
    new TextEncoder().encode(`${h}.${p}`)
  );
  return `${h}.${p}.${toBase64Url(new Uint8Array(sig))}`;
}

function createWorkerAssetsMock() {
  return {
    async fetch(request: Request): Promise<Response> {
      const url = new URL(request.url);
      if (url.pathname.startsWith('/assets/aistudio/')) {
        return new Response('PDF-BINARY-CONTENT', {
          status: 200,
          headers: { 'content-type': 'application/pdf' },
        });
      }
      if (url.pathname === '/index.html' || url.pathname === '/') {
        return new Response('<html><body>SPA</body></html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        });
      }
      return new Response('Not Found', { status: 404 });
    },
  };
}

describe('Firebase ID Token + Cloudflare KV Allowlist Security', () => {
  it('permits verified and approved users across session, course APIs, and protected PDFs', async () => {
    const { jwk, privateKey } = await generateRsaFixture();
    const kv = createMemoryKv();
    const now = Math.floor(Date.now() / 1000);

    await kv.put(
      'approved:approved.student@example.com',
      JSON.stringify({
        email: 'approved.student@example.com',
        status: 'approved',
        addedBy: 'admin@example.com',
        addedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })
    );

    const token = await signTestJwt(privateKey, {
      email: 'Approved.Student@Example.com', // mixed case normalized by server
      email_verified: true,
      sub: 'uid-101',
    });

    const env = {
      APPROVED_STUDENTS_KV: kv,
      ASSETS: createWorkerAssetsMock(),
      tokenVerifierOptions: { jwks: [jwk], nowSeconds: now },
    };

    const sessionRes = await worker.fetch(
      new Request('https://engi.example.com/api/auth/session', {
        headers: { authorization: `Bearer ${token}` },
      }),
      env
    );
    assert.equal(sessionRes.status, 200);
    const sessionJson = (await sessionRes.json()) as {
      ok: boolean;
      approved: boolean;
      isAdmin: boolean;
      user: { email: string; uid: string };
    };
    assert.equal(sessionJson.ok, true);
    assert.equal(sessionJson.approved, true);
    assert.equal(sessionJson.isAdmin, false);
    assert.equal(sessionJson.user.email, 'approved.student@example.com');
    assert.equal(sessionJson.user.uid, 'uid-101');

    const bootstrapRes = await worker.fetch(
      new Request('https://engi.example.com/api/course/bootstrap', {
        headers: { authorization: `Bearer ${token}` },
      }),
      env
    );
    assert.equal(bootstrapRes.status, 200);

    const lessonRes = await worker.fetch(
      new Request('https://engi.example.com/api/course/lessons/12', {
        headers: { authorization: `Bearer ${token}` },
      }),
      env
    );
    assert.equal(lessonRes.status, 200);

    const pdfRes = await worker.fetch(
      new Request('https://engi.example.com/assets/aistudio/faqs_390712b9.pdf', {
        headers: { authorization: `Bearer ${token}` },
      }),
      env
    );
    assert.equal(pdfRes.status, 200);
    assert.equal(await pdfRes.text(), 'PDF-BINARY-CONTENT');
  });

  it('rejects approved but unverified email with HTTP 403 EMAIL_NOT_VERIFIED', async () => {
    const { jwk, privateKey } = await generateRsaFixture();
    const kv = createMemoryKv();
    const now = Math.floor(Date.now() / 1000);

    await kv.put(
      'approved:approved.student@example.com',
      JSON.stringify({
        email: 'approved.student@example.com',
        status: 'approved',
        addedBy: 'admin@example.com',
        addedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })
    );

    const token = await signTestJwt(privateKey, {
      email: 'approved.student@example.com',
      email_verified: false,
    });

    const env = {
      APPROVED_STUDENTS_KV: kv,
      ASSETS: createWorkerAssetsMock(),
      tokenVerifierOptions: { jwks: [jwk], nowSeconds: now },
    };

    for (const url of [
      'https://engi.example.com/api/auth/session',
      'https://engi.example.com/api/course/bootstrap',
      'https://engi.example.com/assets/aistudio/faqs_390712b9.pdf',
    ]) {
      const res = await worker.fetch(
        new Request(url, { headers: { authorization: `Bearer ${token}` } }),
        env
      );
      assert.equal(res.status, 403);
      const body = (await res.json()) as { code: string };
      assert.equal(body.code, 'EMAIL_NOT_VERIFIED');
    }
  });

  it('rejects verified but unapproved email with HTTP 403 EMAIL_NOT_APPROVED', async () => {
    const { jwk, privateKey } = await generateRsaFixture();
    const kv = createMemoryKv();
    const now = Math.floor(Date.now() / 1000);

    const token = await signTestJwt(privateKey, {
      email: 'stranger@example.com',
      email_verified: true,
    });

    const env = {
      APPROVED_STUDENTS_KV: kv,
      ASSETS: createWorkerAssetsMock(),
      tokenVerifierOptions: { jwks: [jwk], nowSeconds: now },
    };

    const res = await worker.fetch(
      new Request('https://engi.example.com/api/auth/session', {
        headers: { authorization: `Bearer ${token}` },
      }),
      env
    );
    assert.equal(res.status, 403);
    const body = (await res.json()) as { code: string };
    assert.equal(body.code, 'EMAIL_NOT_APPROVED');
  });

  it('rejects expired, tampered, wrong-issuer, wrong-audience, and unsigned tokens with HTTP 401', async () => {
    const { jwk, privateKey } = await generateRsaFixture();
    const { privateKey: wrongKey } = await generateRsaFixture('wrong-kid');
    const kv = createMemoryKv();
    const now = Math.floor(Date.now() / 1000);

    await kv.put(
      'approved:approved.student@example.com',
      JSON.stringify({
        email: 'approved.student@example.com',
        status: 'approved',
        addedBy: 'admin@example.com',
        addedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })
    );

    const env: WorkerApiEnv = {
      APPROVED_STUDENTS_KV: kv,
      tokenVerifierOptions: { jwks: [jwk], nowSeconds: now },
    };

    // Expired token
    const expiredToken = await signTestJwt(privateKey, { exp: now - 5, iat: now - 3600 });
    const expiredRes = await handleApiRequest(
      new Request('https://engi.example.com/api/auth/session', {
        headers: { authorization: `Bearer ${expiredToken}` },
      }),
      env
    );
    assert.equal(expiredRes.status, 401);
    assert.equal(((await expiredRes.json()) as { code: string }).code, 'TOKEN_EXPIRED');

    // Tampered payload with original signature
    const validToken = await signTestJwt(privateKey, {});
    const parts = validToken.split('.');
    const tamperedPayload = toBase64Url(
      JSON.stringify({
        iss: `https://securetoken.google.com/${firebaseConfig.projectId}`,
        aud: firebaseConfig.projectId,
        sub: 'uid-admin',
        email: 'admin@example.com',
        email_verified: true,
        admin: true,
        iat: now - 10,
        exp: now + 3600,
      })
    );
    const tamperedToken = `${parts[0]}.${tamperedPayload}.${parts[2]}`;
    const tamperedRes = await handleApiRequest(
      new Request('https://engi.example.com/api/auth/session', {
        headers: { authorization: `Bearer ${tamperedToken}` },
      }),
      env
    );
    assert.equal(tamperedRes.status, 401);
    assert.equal(((await tamperedRes.json()) as { code: string }).code, 'TOKEN_INVALID');

    // Wrong audience
    const wrongAudToken = await signTestJwt(privateKey, { aud: 'other-firebase-project' });
    await assert.rejects(
      () =>
        verifyFirebaseIdToken(wrongAudToken, {
          projectId: firebaseConfig.projectId,
          jwks: [jwk],
          nowSeconds: now,
        }),
      (err: unknown) =>
        err instanceof FirebaseTokenVerificationError && err.code === 'TOKEN_INVALID'
    );

    // Wrong issuer
    const wrongIssToken = await signTestJwt(privateKey, { iss: 'https://evil.example.com' });
    await assert.rejects(
      () =>
        verifyFirebaseIdToken(wrongIssToken, {
          projectId: firebaseConfig.projectId,
          jwks: [jwk],
          nowSeconds: now,
        }),
      (err: unknown) =>
        err instanceof FirebaseTokenVerificationError && err.code === 'TOKEN_INVALID'
    );

    // Signed by unknown key ID
    const wrongKeyToken = await signTestJwt(wrongKey, {}, { kid: 'firebase-kid-1' });
    const wrongKeyRes = await handleApiRequest(
      new Request('https://engi.example.com/api/course/bootstrap', {
        headers: { authorization: `Bearer ${wrongKeyToken}` },
      }),
      env
    );
    assert.equal(wrongKeyRes.status, 401);

    // Direct API & private PDF access without token
    for (const url of [
      'https://engi.example.com/api/auth/session',
      'https://engi.example.com/api/course/bootstrap',
      'https://engi.example.com/api/course/lessons/1',
      'https://engi.example.com/api/resources',
      'https://engi.example.com/api/admin/allowlist',
      'https://engi.example.com/assets/aistudio/faqs_390712b9.pdf',
    ]) {
      const res = await worker.fetch(new Request(url), {
        ...env,
        ASSETS: createWorkerAssetsMock(),
      });
      assert.equal(res.status, 401, `Expected 401 for unauthenticated ${url}`);
    }
  });

  it('enforces administrator RBAC and handles account revocation and disabling across devices', async () => {
    const { jwk, privateKey } = await generateRsaFixture();
    const kv = createMemoryKv();
    const now = Math.floor(Date.now() / 1000);

    const adminEmail = 'director@engipremium.edu.pk';
    const studentEmail = 'candidate@example.com';

    const adminToken = await signTestJwt(privateKey, {
      sub: 'uid-admin-1',
      email: adminEmail,
      email_verified: true,
    });
    const studentToken = await signTestJwt(privateKey, {
      sub: 'uid-student-2',
      email: studentEmail,
      email_verified: true,
    });

    const env: WorkerApiEnv = {
      APPROVED_STUDENTS_KV: kv,
      ADMIN_EMAILS: adminEmail,
      tokenVerifierOptions: { jwks: [jwk], nowSeconds: now },
    };

    // 1. Admin adds student with mixed casing -> normalized lowercase in KV
    const addRes = await handleApiRequest(
      new Request('https://engi.example.com/api/admin/allowlist', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${adminToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          email: '  Candidate@Example.COM  ',
          fullName: 'Candidate Student',
        }),
      }),
      env
    );
    assert.equal(addRes.status, 200);
    assert.ok(kv.raw.has(`approved:${studentEmail}`));

    // 2. Approved student enters from Device A and Device B, but CANNOT access /api/admin/allowlist
    const deviceARes = await handleApiRequest(
      new Request('https://engi.example.com/api/course/bootstrap', {
        headers: { authorization: `Bearer ${studentToken}` },
      }),
      env
    );
    assert.equal(deviceARes.status, 200);

    const studentAdminAttempt = await handleApiRequest(
      new Request('https://engi.example.com/api/admin/allowlist', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${studentToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ email: 'friend@example.com' }),
      }),
      env
    );
    assert.equal(studentAdminAttempt.status, 403);
    assert.equal(((await studentAdminAttempt.json()) as { code: string }).code, 'ADMIN_REQUIRED');

    // 3. Admin disables student account -> rejected with 403 ACCOUNT_DISABLED
    const disableRes = await handleApiRequest(
      new Request('https://engi.example.com/api/admin/users/status', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${adminToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ email: studentEmail, disabled: true }),
      }),
      env
    );
    assert.equal(disableRes.status, 200);

    const disabledCheck = await handleApiRequest(
      new Request('https://engi.example.com/api/auth/session', {
        headers: { authorization: `Bearer ${studentToken}` },
      }),
      env
    );
    assert.equal(disabledCheck.status, 403);
    assert.equal(((await disabledCheck.json()) as { code: string }).code, 'ACCOUNT_DISABLED');

    // Re-enable user, then revoke access -> rejected with 403 ACCESS_REVOKED across devices
    await handleApiRequest(
      new Request('https://engi.example.com/api/admin/users/status', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${adminToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ email: studentEmail, disabled: false }),
      }),
      env
    );

    const revokeRes = await handleApiRequest(
      new Request('https://engi.example.com/api/admin/allowlist', {
        method: 'DELETE',
        headers: {
          authorization: `Bearer ${adminToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ email: studentEmail }),
      }),
      env
    );
    assert.equal(revokeRes.status, 200);

    const revokedCheck = await handleApiRequest(
      new Request('https://engi.example.com/api/course/bootstrap', {
        headers: { authorization: `Bearer ${studentToken}` },
      }),
      env
    );
    assert.equal(revokedCheck.status, 403);
    assert.equal(((await revokedCheck.json()) as { code: string }).code, 'ACCESS_REVOKED');

    // 4. Admin cannot self-revoke
    const selfRevoke = await handleApiRequest(
      new Request('https://engi.example.com/api/admin/allowlist', {
        method: 'DELETE',
        headers: {
          authorization: `Bearer ${adminToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ email: adminEmail }),
      }),
      env
    );
    assert.equal(selfRevoke.status, 400);
  });

  it('allows the designated primary admin email without email verification while enforcing strict checks for everyone else', async () => {
    const { jwk, privateKey } = await generateRsaFixture();
    const { privateKey: wrongKey } = await generateRsaFixture('wrong-kid');
    const kv = createMemoryKv();
    const now = Math.floor(Date.now() / 1000);

    const env = {
      APPROVED_STUDENTS_KV: kv,
      ADMIN_EMAILS: 'secondary.admin@example.com',
      ASSETS: createWorkerAssetsMock(),
      tokenVerifierOptions: { jwks: [jwk], nowSeconds: now },
    };

    // Valid Firebase-signed token for primary admin with email_verified: false (mixed case)
    const primaryAdminToken = await signTestJwt(privateKey, {
      sub: 'uid-primary-admin',
      email: 'WaleedTanveer56@Gmail.com',
      email_verified: false,
    });

    const sessionRes = await worker.fetch(
      new Request('https://engi.example.com/api/auth/session', {
        headers: { authorization: `Bearer ${primaryAdminToken}` },
      }),
      env
    );
    assert.equal(sessionRes.status, 200);
    const sessionBody = (await sessionRes.json()) as {
      ok: boolean;
      emailVerified: boolean;
      approved: boolean;
      isAdmin: boolean;
      user: { email: string };
    };
    assert.equal(sessionBody.ok, true);
    assert.equal(sessionBody.emailVerified, true);
    assert.equal(sessionBody.approved, true);
    assert.equal(sessionBody.isAdmin, true);
    assert.equal(sessionBody.user.email, 'waleedtanveer56@gmail.com');

    // Primary admin can reach admin allowlist and protected PDFs immediately
    const allowlistRes = await worker.fetch(
      new Request('https://engi.example.com/api/admin/allowlist', {
        headers: { authorization: `Bearer ${primaryAdminToken}` },
      }),
      env
    );
    assert.equal(allowlistRes.status, 200);

    const pdfRes = await worker.fetch(
      new Request('https://engi.example.com/assets/aistudio/faqs_390712b9.pdf', {
        headers: { authorization: `Bearer ${primaryAdminToken}` },
      }),
      env
    );
    assert.equal(pdfRes.status, 200);

    // Other admin emails with email_verified: false MUST still be rejected with 403 EMAIL_NOT_VERIFIED
    const secondaryAdminToken = await signTestJwt(privateKey, {
      sub: 'uid-secondary-admin',
      email: 'secondary.admin@example.com',
      email_verified: false,
    });
    const secondaryRes = await worker.fetch(
      new Request('https://engi.example.com/api/auth/session', {
        headers: { authorization: `Bearer ${secondaryAdminToken}` },
      }),
      env
    );
    assert.equal(secondaryRes.status, 403);
    assert.equal(((await secondaryRes.json()) as { code: string }).code, 'EMAIL_NOT_VERIFIED');

    // Primary admin with invalid signature or expired token MUST still be rejected with 401
    const forgedAdminToken = await signTestJwt(
      wrongKey,
      { sub: 'uid-primary-admin', email: 'waleedtanveer56@gmail.com', email_verified: false },
      { kid: 'firebase-kid-1' }
    );
    const forgedRes = await worker.fetch(
      new Request('https://engi.example.com/api/auth/session', {
        headers: { authorization: `Bearer ${forgedAdminToken}` },
      }),
      env
    );
    assert.equal(forgedRes.status, 401);

    // Disabled primary admin in KV is still blocked with 403 ACCOUNT_DISABLED
    await kv.put('disabled_email:waleedtanveer56@gmail.com', new Date().toISOString());
    const disabledRes = await worker.fetch(
      new Request('https://engi.example.com/api/auth/session', {
        headers: { authorization: `Bearer ${primaryAdminToken}` },
      }),
      env
    );
    assert.equal(disabledRes.status, 403);
    assert.equal(((await disabledRes.json()) as { code: string }).code, 'ACCOUNT_DISABLED');
  });
});
