export interface FirebaseJwtClaims {
  iss: string;
  aud: string;
  sub: string;
  user_id?: string;
  email: string;
  email_verified: boolean;
  name?: string;
  picture?: string;
  auth_time?: number;
  iat: number;
  exp: number;
  admin?: boolean;
  firebase?: {
    sign_in_provider?: string;
    identities?: Record<string, unknown>;
  };
  [key: string]: unknown;
}

export type TokenVerificationErrorCode =
  | 'TOKEN_MISSING'
  | 'TOKEN_MALFORMED'
  | 'TOKEN_EXPIRED'
  | 'TOKEN_INVALID'
  | 'EMAIL_MISSING'
  | 'EMAIL_NOT_VERIFIED';

export class FirebaseTokenVerificationError extends Error {
  readonly code: TokenVerificationErrorCode;
  readonly httpStatus: 401 | 403;
  readonly email?: string;

  constructor(
    code: TokenVerificationErrorCode,
    message: string,
    httpStatus: 401 | 403 = 401,
    email?: string
  ) {
    super(message);
    this.name = 'FirebaseTokenVerificationError';
    this.code = code;
    this.httpStatus = httpStatus;
    this.email = email;
  }
}

export interface JwkKey extends JsonWebKey {
  kid?: string;
  alg?: string;
  use?: string;
  kty?: string;
}

export interface VerifyFirebaseTokenOptions {
  projectId: string;
  nowSeconds?: number;
  jwks?: JwkKey[];
  fetchJwks?: () => Promise<JwkKey[]>;
  /** Exact normalized emails explicitly pre-verified by server configuration */
  exemptUnverifiedEmails?: Set<string>;
}

const FIREBASE_JWK_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

interface CachedJwks {
  keys: JwkKey[];
  expiresAtMs: number;
}

let jwksCache: CachedJwks | null = null;
const importedKeyCache = new Map<string, CryptoKey>();

function decodeBase64UrlToBytes(input: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(input)) {
    throw new FirebaseTokenVerificationError('TOKEN_MALFORMED', 'Invalid base64url segment in token.', 401);
  }
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeBase64UrlJson<T>(segment: string): T {
  try {
    const bytes = decodeBase64UrlToBytes(segment);
    const jsonText = new TextDecoder().decode(bytes);
    return JSON.parse(jsonText) as T;
  } catch (err) {
    if (err instanceof FirebaseTokenVerificationError) throw err;
    throw new FirebaseTokenVerificationError('TOKEN_MALFORMED', 'Malformed JWT JSON segment.', 401);
  }
}

function parseCacheMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 300;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return 300;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, 86400) : 300;
}

export async function fetchGoogleFirebaseJwks(forceRefresh = false): Promise<JwkKey[]> {
  const now = Date.now();
  if (!forceRefresh && jwksCache && jwksCache.expiresAtMs > now) {
    return jwksCache.keys;
  }

  const response = await fetch(FIREBASE_JWK_URL, {
    headers: { accept: 'application/json' },
  });
  if (!response.ok) {
    throw new FirebaseTokenVerificationError(
      'TOKEN_INVALID',
      `Unable to fetch trusted Firebase public signing keys (${response.status}).`,
      401
    );
  }

  const data = (await response.json()) as { keys?: JwkKey[] };
  if (!Array.isArray(data.keys) || data.keys.length === 0) {
    throw new FirebaseTokenVerificationError(
      'TOKEN_INVALID',
      'Trusted Firebase JWK endpoint returned no signing keys.',
      401
    );
  }

  const maxAge = parseCacheMaxAgeSeconds(response.headers.get('cache-control'));
  jwksCache = {
    keys: data.keys,
    expiresAtMs: now + maxAge * 1000,
  };
  return data.keys;
}

async function importRsaPublicKey(jwk: JwkKey, cacheKey?: string): Promise<CryptoKey> {
  if (cacheKey) {
    const cached = importedKeyCache.get(cacheKey);
    if (cached) return cached;
  }

  const key = await crypto.subtle.importKey(
    'jwk',
    {
      kty: jwk.kty || 'RSA',
      n: jwk.n,
      e: jwk.e,
      alg: 'RS256',
      ext: true,
    },
    {
      name: 'RSASSA-PKCS1-v1_5',
      hash: { name: 'SHA-256' },
    },
    false,
    ['verify']
  );

  if (cacheKey) {
    importedKeyCache.set(cacheKey, key);
  }
  return key;
}

export function clearFirebaseJwksCache(): void {
  jwksCache = null;
  importedKeyCache.clear();
}

export function extractBearerToken(request: Request): string | null {
  const authHeader = request.headers.get('authorization') || request.headers.get('Authorization');
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  return token.length > 0 ? token : null;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function verifyFirebaseIdToken(
  token: string,
  options: VerifyFirebaseTokenOptions
): Promise<FirebaseJwtClaims> {
  if (!token || typeof token !== 'string') {
    throw new FirebaseTokenVerificationError('TOKEN_MISSING', 'Authentication token is required.', 401);
  }

  const trimmed = token.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3) {
    throw new FirebaseTokenVerificationError('TOKEN_MALFORMED', 'JWT must contain three segments.', 401);
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: unknown; kid?: unknown; typ?: unknown }>(headerB64);
  const payload = decodeBase64UrlJson<Record<string, unknown>>(payloadB64);

  if (header.alg !== 'RS256') {
    throw new FirebaseTokenVerificationError('TOKEN_INVALID', 'Unsupported JWT signing algorithm.', 401);
  }
  if (typeof header.kid !== 'string' || header.kid.trim().length === 0) {
    throw new FirebaseTokenVerificationError('TOKEN_INVALID', 'JWT header is missing key identifier (kid).', 401);
  }

  // Resolve signing key from trusted JWKs
  let keys: JwkKey[];
  if (options.jwks) {
    keys = options.jwks;
  } else if (options.fetchJwks) {
    keys = await options.fetchJwks();
  } else {
    keys = await fetchGoogleFirebaseJwks(false);
    if (!keys.some((k) => k.kid === header.kid)) {
      keys = await fetchGoogleFirebaseJwks(true);
    }
  }

  const matchingJwk = keys.find((k) => k.kid === header.kid);
  if (!matchingJwk) {
    throw new FirebaseTokenVerificationError(
      'TOKEN_INVALID',
      'Token signing key (kid) does not match trusted Firebase signing keys.',
      401
    );
  }

  const signatureBytes = decodeBase64UrlToBytes(signatureB64);
  const signedData = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const cacheKey = options.jwks || options.fetchJwks ? undefined : `kid:${header.kid}:${matchingJwk.n?.slice(0, 16) || ''}`;

  let signatureValid = false;
  try {
    const publicKey = await importRsaPublicKey(matchingJwk, cacheKey);
    signatureValid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      publicKey,
      signatureBytes as BufferSource,
      signedData as BufferSource
    );
  } catch {
    signatureValid = false;
  }

  if (!signatureValid) {
    throw new FirebaseTokenVerificationError('TOKEN_INVALID', 'Invalid Firebase ID token signature.', 401);
  }

  // Claim verification per Firebase ID token verification specification
  const nowSeconds = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${options.projectId}`;

  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
    throw new FirebaseTokenVerificationError('TOKEN_INVALID', 'Token is missing expiry claim.', 401);
  }
  if (payload.exp <= nowSeconds) {
    throw new FirebaseTokenVerificationError('TOKEN_EXPIRED', 'Your session token has expired. Please sign in again.', 401);
  }

  if (typeof payload.iat !== 'number' || !Number.isFinite(payload.iat) || payload.iat > nowSeconds + 60) {
    throw new FirebaseTokenVerificationError('TOKEN_INVALID', 'Token issued-at timestamp is invalid.', 401);
  }

  if (
    payload.auth_time !== undefined &&
    (typeof payload.auth_time !== 'number' || !Number.isFinite(payload.auth_time) || payload.auth_time > nowSeconds + 60)
  ) {
    throw new FirebaseTokenVerificationError('TOKEN_INVALID', 'Token auth_time claim is invalid.', 401);
  }

  if (payload.aud !== options.projectId) {
    throw new FirebaseTokenVerificationError('TOKEN_INVALID', 'Token audience does not match this application.', 401);
  }

  if (payload.iss !== expectedIssuer) {
    throw new FirebaseTokenVerificationError('TOKEN_INVALID', 'Token issuer is not trusted.', 401);
  }

  if (typeof payload.sub !== 'string' || payload.sub.trim().length === 0 || payload.sub.length > 128) {
    throw new FirebaseTokenVerificationError('TOKEN_INVALID', 'Token subject (user ID) is invalid.', 401);
  }

  if (typeof payload.email !== 'string' || payload.email.trim().length === 0) {
    throw new FirebaseTokenVerificationError(
      'EMAIL_MISSING',
      'Authenticated account does not include an email address.',
      403
    );
  }

  const normalizedEmail = normalizeEmail(payload.email);

  const emailVerified = payload.email_verified === true;
  const isExempt = Boolean(options.exemptUnverifiedEmails?.has(normalizedEmail));

  if (!emailVerified && !isExempt) {
    throw new FirebaseTokenVerificationError(
      'EMAIL_NOT_VERIFIED',
      'Your email address has not been verified yet. Please verify your email before entering Engi Premium.',
      403,
      normalizedEmail
    );
  }

  return {
    ...(payload as Record<string, unknown>),
    iss: payload.iss,
    aud: payload.aud,
    sub: payload.sub,
    email: normalizedEmail,
    email_verified: emailVerified,
    iat: payload.iat,
    exp: payload.exp,
  } as FirebaseJwtClaims;
}
