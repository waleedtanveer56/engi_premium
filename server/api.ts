import firebaseConfig from '../firebase-applet-config.json';
import {
  extractBearerToken,
  FirebaseTokenVerificationError,
  normalizeEmail,
  verifyFirebaseIdToken,
  type FirebaseJwtClaims,
  type VerifyFirebaseTokenOptions,
} from './firebaseJwt.ts';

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

export interface WorkerApiEnv {
  NODE_ENV?: string;
  ENGI_LICENCE_SECRET?: string;
  YOUTUBE_API_KEY?: string;
  FIREBASE_PROJECT_ID?: string;
  ADMIN_EMAILS?: string;
  ADMIN_API_SECRET?: string;
  APPROVED_STUDENTS_KV?: KVNamespaceLike;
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

interface YouTubeCacheEntry {
  fetchedAt: number;
  payload: unknown;
}

const youtubePlaylistCache = new Map<string, YouTubeCacheEntry>();
const YT_CACHE_TTL_MS = 30 * 60 * 1000;
const DEMO_ACCESS_CODES = ['ENGI-DEMO-2026', 'ICAP-ECS-TRIAL', 'ENGI-PREVIEW'];

const APPROVED_KEY_PREFIX = 'approved:';
const DISABLED_EMAIL_PREFIX = 'disabled_email:';
const DISABLED_UID_PREFIX = 'disabled_uid:';
const ADMIN_ROLE_PREFIX = 'admin_role:';

export const DEFAULT_PRIMARY_ADMIN_EMAIL = 'waleedtanveer56@gmail.com';
const PRE_VERIFIED_ADMIN_EMAILS = new Set<string>([DEFAULT_PRIMARY_ADMIN_EMAIL]);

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

export function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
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
  const set = new Set<string>([DEFAULT_PRIMARY_ADMIN_EMAIL]);
  const raw = env.ADMIN_EMAILS || '';
  for (const part of raw.split(/[,;\s]+/)) {
    const normalized = normalizeEmail(part);
    if (normalized && isValidEmailFormat(normalized)) {
      set.add(normalized);
    }
  }
  return set;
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
          code: 'UNAUTHENTICATED',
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
      exemptUnverifiedEmails: PRE_VERIFIED_ADMIN_EMAILS,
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

async function authenticateAdminRequest(
  request: Request,
  env: WorkerApiEnv
): Promise<{ ok: true; actorEmail: string; context: AuthenticatedStudentContext | null } | { ok: false; response: Response }> {
  const adminSecret = (env.ADMIN_API_SECRET || '').trim();
  const providedSecret = (request.headers.get('x-admin-secret') || '').trim();
  if (adminSecret && providedSecret && timingSafeEqualString(providedSecret, adminSecret)) {
    if (!env.APPROVED_STUDENTS_KV) {
      return {
        ok: false,
        response: jsonResponse(
          { ok: false, code: 'ALLOWLIST_UNAVAILABLE', error: 'Cloudflare KV binding is not configured.' },
          503
        ),
      };
    }
    return { ok: true, actorEmail: 'admin-api-key', context: null };
  }

  const auth = await authenticateApprovedRequest(request, env);
  if (!auth.ok) {
    return auth;
  }

  if (!auth.context.isAdmin) {
    return {
      ok: false,
      response: jsonResponse(
        {
          ok: false,
          code: 'ADMIN_REQUIRED',
          error: 'Administrator permissions are required to manage the approved student list.',
        },
        403
      ),
    };
  }

  return {
    ok: true,
    actorEmail: auth.context.email,
    context: auth.context,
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
        'access-control-allow-headers': 'content-type,authorization,x-admin-secret',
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

    return jsonResponse({
      ok: true,
      status: 'healthy',
      service: 'engi-premium-api',
      version: '4.0.0',
      mode: 'ai_free_deterministic',
      aiEnabled: false,
      authRequired: true,
      kvConfigured: Boolean(env.APPROVED_STUDENTS_KV),
      environment: env.NODE_ENV || 'production',
      youtubeSyncConfigured: Boolean(ytKey && ytKey !== 'MY_YOUTUBE_API_KEY'),
      licenceVerificationConfigured: licenceCodes.length > 0,
      timestamp: new Date().toISOString(),
    });
  }

  // 2. Session & Approval Verification Endpoint (Authoritative Gate for Frontend)
  if ((pathname === '/api/auth/session' || pathname === '/api/auth/verify') && (method === 'GET' || method === 'POST')) {
    const auth = await authenticateApprovedRequest(request, env);
    if (!auth.ok) {
      return auth.response;
    }

    return jsonResponse({
      ok: true,
      authenticated: true,
      emailVerified:
        auth.context.claims.email_verified === true ||
        PRE_VERIFIED_ADMIN_EMAILS.has(auth.context.email),
      approved: true,
      isAdmin: auth.context.isAdmin,
      user: {
        uid: auth.context.uid,
        email: auth.context.email,
        name: typeof auth.context.claims.name === 'string' ? auth.context.claims.name : undefined,
      },
      verifiedAt: new Date().toISOString(),
    });
  }

  // 3. Administrator Allowlist Management Endpoints (strictly RBAC protected)
  if (pathname === '/api/admin/allowlist') {
    const adminAuth = await authenticateAdminRequest(request, env);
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
      let body: { email?: unknown; emails?: unknown; fullName?: unknown; note?: unknown } = {};
      try {
        body = (await request.json()) as typeof body;
      } catch {
        return jsonResponse({ ok: false, error: 'Invalid JSON request payload.' }, 400);
      }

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
      for (const email of normalizedUnique) {
        const existing = await readApprovalRecord(kv, email);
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
      let body: { email?: unknown; purge?: unknown } = {};
      try {
        if (request.headers.get('content-type')?.includes('application/json')) {
          body = (await request.json()) as typeof body;
        }
      } catch {
        // fallback to query param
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

      if (adminAuth.context && email === adminAuth.context.email) {
        return jsonResponse(
          {
            ok: false,
            error: 'Administrators cannot revoke their own active admin email from this console.',
          },
          400
        );
      }

      if (purge) {
        await kv.delete(`${APPROVED_KEY_PREFIX}${email}`);
        await kv.delete(`${DISABLED_EMAIL_PREFIX}${email}`);
        return jsonResponse({ ok: true, email, action: 'purged' });
      }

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
      return jsonResponse({ ok: true, email, action: 'revoked', entry: revokedRecord });
    }

    return jsonResponse({ ok: false, error: 'Method not allowed.' }, 405);
  }

  if (pathname === '/api/admin/users/status' && method === 'POST') {
    const adminAuth = await authenticateAdminRequest(request, env);
    if (!adminAuth.ok) {
      return adminAuth.response;
    }
    const kv = env.APPROVED_STUDENTS_KV!;

    let body: { email?: unknown; disabled?: unknown } = {};
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return jsonResponse({ ok: false, error: 'Invalid JSON request payload.' }, 400);
    }

    const email = typeof body.email === 'string' ? normalizeEmail(body.email) : '';
    if (!email || !isValidEmailFormat(email)) {
      return jsonResponse({ ok: false, error: 'A valid email address is required.' }, 400);
    }
    if (adminAuth.context && email === adminAuth.context.email) {
      return jsonResponse({ ok: false, error: 'You cannot disable your own administrator account.' }, 400);
    }

    const disabled = body.disabled === true;
    if (disabled) {
      await kv.put(`${DISABLED_EMAIL_PREFIX}${email}`, new Date().toISOString());
    } else {
      await kv.delete(`${DISABLED_EMAIL_PREFIX}${email}`);
    }
    return jsonResponse({ ok: true, email, disabled });
  }

  // 4. All Protected Course, Resource, Licence, YouTube & AI Endpoints require verified + approved auth
  const auth = await authenticateApprovedRequest(request, env);
  if (!auth.ok) {
    return auth.response;
  }

  // 4a. Protected Dashboard & Course Content Bootstrap
  if (pathname === '/api/course/bootstrap' && method === 'GET') {
    return jsonResponse({
      ok: true,
      user: {
        uid: auth.context.uid,
        email: auth.context.email,
        isAdmin: auth.context.isAdmin,
      },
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

  // 4b. Protected Lesson Access Gate
  if (pathname.startsWith('/api/course/lessons/') && method === 'GET') {
    const idSegment = pathname.slice('/api/course/lessons/'.length);
    const lessonId = Number(idSegment);
    if (!Number.isInteger(lessonId) || lessonId < 1 || lessonId > 34) {
      return jsonResponse({ ok: false, error: 'Lesson not found.' }, 404);
    }
    return jsonResponse({
      ok: true,
      lessonId,
      uid: auth.context.uid,
      authorized: true,
      verifiedAt: new Date().toISOString(),
    });
  }

  // 4c. Private Resources Catalog
  if (pathname === '/api/resources' && method === 'GET') {
    return jsonResponse({
      ok: true,
      resources: PRIVATE_RESOURCE_CATALOG,
    });
  }

  // 4d. Protected Access & Evaluation Licence Verification
  if (pathname === '/api/licence/verify' && method === 'POST') {
    let body: { code?: unknown } = {};
    try {
      body = (await request.json()) as { code?: unknown };
    } catch {
      return jsonResponse({ valid: false, message: 'Invalid JSON request payload.' }, 400);
    }

    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    if (!code || code.length > 64) {
      return jsonResponse({ valid: false, message: 'Please enter a valid access code.' }, 400);
    }

    const envCodes = (env.ENGI_LICENCE_SECRET || '')
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);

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
        message: 'Access code verified via licence service.',
      });
    }

    let matchedDemo = false;
    for (const demoCode of DEMO_ACCESS_CODES) {
      if (timingSafeEqualString(code, demoCode)) {
        matchedDemo = true;
      }
    }

    if (matchedDemo) {
      return jsonResponse({
        valid: true,
        mode: 'demo',
        planName: 'Engi Premium — Evaluation Access',
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        message:
          'Evaluation access activated. Production student licensing uses ENGI_LICENCE_SECRET verification.',
      });
    }

    return jsonResponse(
      {
        valid: false,
        message:
          'Unrecognised access code. Use ENGI-DEMO-2026 for evaluation mode or contact your course administrator.',
      },
      401
    );
  }

  // 4e. Protected YouTube Playlist Metadata Sync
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
