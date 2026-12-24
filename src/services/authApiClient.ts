import { auth } from '../lib/firebase';

export interface ServerAuthSession {
  ok: true;
  authenticated: true;
  emailVerified: true;
  approved: true;
  isAdmin: boolean;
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

export type ServerRejectionCode =
  | 'UNAUTHENTICATED'
  | 'TOKEN_MISSING'
  | 'TOKEN_MALFORMED'
  | 'TOKEN_EXPIRED'
  | 'TOKEN_INVALID'
  | 'EMAIL_MISSING'
  | 'EMAIL_NOT_VERIFIED'
  | 'EMAIL_NOT_APPROVED'
  | 'ACCESS_REVOKED'
  | 'ACCOUNT_DISABLED'
  | 'ADMIN_REQUIRED'
  | 'ALLOWLIST_UNAVAILABLE';

export class AuthApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly email?: string;

  constructor(status: number, code: string, message: string, email?: string) {
    super(message);
    this.name = 'AuthApiError';
    this.status = status;
    this.code = code;
    this.email = email;
  }
}

type SessionInvalidationListener = (info: { status: number; code: string; message: string; email?: string }) => void;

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

export async function authenticatedFetch(
  input: string,
  init: RequestInit = {},
  options: { skipGlobalInvalidation?: boolean } = {}
): Promise<Response> {
  const sendWithToken = async (token: string): Promise<Response> => {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    return fetch(input, { ...init, headers });
  };

  let token = await getFreshBearerToken(false);
  let response = await sendWithToken(token);

  if (response.status === 401) {
    try {
      token = await getFreshBearerToken(true);
      response = await sendWithToken(token);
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

  if ((response.status === 401 || response.status === 403) && !options.skipGlobalInvalidation) {
    try {
      const cloned = response.clone();
      const body = (await cloned.json()) as { code?: string; error?: string; email?: string };
      if (
        body.code &&
        [
          'TOKEN_EXPIRED',
          'TOKEN_INVALID',
          'UNAUTHENTICATED',
          'EMAIL_NOT_VERIFIED',
          'EMAIL_NOT_APPROVED',
          'ACCESS_REVOKED',
          'ACCOUNT_DISABLED',
        ].includes(body.code)
      ) {
        sessionInvalidationListener?.({
          status: response.status,
          code: body.code,
          message: body.error || 'Access denied.',
          email: body.email,
        });
      }
    } catch {
      // Ignore non-JSON error payloads
    }
  }

  return response;
}

export async function verifyServerSession(forceRefreshToken = false): Promise<ServerAuthSession> {
  const sendVerify = async (token: string) => {
    const response = await fetch('/api/auth/session', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        'Cache-Control': 'no-store',
      },
    });
    const data = (await response.json()) as Partial<ServerAuthSession> & {
      code?: string;
      error?: string;
      email?: string;
    };
    return { response, data };
  };

  let token = await getFreshBearerToken(forceRefreshToken);
  let { response, data } = await sendVerify(token);

  if (response.status === 403 && data.code === 'EMAIL_NOT_VERIFIED' && auth.currentUser) {
    try {
      await auth.currentUser.reload();
      if (auth.currentUser.emailVerified) {
        token = await getFreshBearerToken(true);
        ({ response, data } = await sendVerify(token));
      }
    } catch {
      // Fall through to standard error handling below
    }
  }

  if (!response.ok || !data.ok || !data.approved) {
    throw new AuthApiError(
      response.status,
      data.code || (response.status === 401 ? 'TOKEN_INVALID' : 'EMAIL_NOT_APPROVED'),
      data.error || 'Access could not be verified.',
      data.email
    );
  }

  return data as ServerAuthSession;
}

export async function fetchProtectedCourseBootstrap(): Promise<ProtectedCourseBootstrap> {
  const response = await authenticatedFetch('/api/course/bootstrap', { method: 'GET' });
  const data = (await response.json()) as Partial<ProtectedCourseBootstrap> & {
    code?: string;
    error?: string;
    email?: string;
  };
  if (!response.ok || !data.ok) {
    throw new AuthApiError(
      response.status,
      data.code || 'ACCESS_DENIED',
      data.error || 'Unable to load protected course resources.',
      data.email
    );
  }
  return data as ProtectedCourseBootstrap;
}
