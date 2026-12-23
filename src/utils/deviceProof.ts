/**
 * Shared cryptographic device-proof protocol (ECDSA P-256 / SHA-256).
 *
 * Used identically by:
 * - Browser client (`src/services/deviceCryptoService.ts`, `src/services/authApiClient.ts`)
 * - Cloudflare Worker (`server/api.ts`, `server/studentDeviceDO.ts`)
 * - Express dev server (`server.ts`)
 * - Automated security tests (`src/utils/*.test.ts`)
 *
 * Zero Node-only or DOM-only dependencies.
 */

export const DEVICE_PROOF_VERSION = '1';
export const DEVICE_PROOF_MAX_SKEW_MS = 5 * 60 * 1000; // ±5 minutes
export const DEVICE_NONCE_TTL_MS = 10 * 60 * 1000; // Retain consumed nonces longer than skew window
export const DEVICE_CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 minutes to complete enrollment/session challenge
export const ADMIN_REAUTH_MAX_AGE_SECONDS = 15 * 60; // 15 minutes for sensitive admin resets

export const PROOF_HEADERS = {
  VERSION: 'x-engi-proof-version',
  SESSION_ID: 'x-engi-session-id',
  TIMESTAMP: 'x-engi-timestamp',
  NONCE: 'x-engi-nonce',
  SIGNATURE: 'x-engi-signature',
} as const;

export interface PublicJwkEC {
  kty: 'EC';
  crv: 'P-256';
  x: string;
  y: string;
  ext?: boolean;
  key_ops?: string[];
}

export interface ProofHeaderValues {
  version: string;
  sessionId: string;
  timestamp: string;
  nonce: string;
  signature: string;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlToBytes(input: string): Uint8Array | null {
  if (!input || typeof input !== 'string' || !/^[A-Za-z0-9_-]+$/.test(input)) {
    return null;
  }
  try {
    const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function generateSecureNonce(byteLength = 24): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export function generateEnrollmentCode(): string {
  // Unambiguous uppercase alphanumeric characters (excludes 0, O, 1, I, L)
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  let raw = '';
  for (let i = 0; i < bytes.length; i++) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

export function normalizeEnrollmentCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export async function sha256Hex(input: string | Uint8Array): Promise<string> {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return bytesToHex(new Uint8Array(digest));
}

export async function hashEnrollmentCode(code: string, salt?: string): Promise<string> {
  const normalized = normalizeEnrollmentCode(code);
  const material = salt ? `engi-enroll-v1:${salt}:${normalized}` : `engi-enroll-v1:${normalized}`;
  return sha256Hex(material);
}

export function isValidPublicJwkEC(candidate: unknown): candidate is PublicJwkEC {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return false;
  }
  const jwk = candidate as Record<string, unknown>;
  if (jwk.kty !== 'EC' || jwk.crv !== 'P-256') return false;
  if (typeof jwk.x !== 'string' || typeof jwk.y !== 'string') return false;
  if (jwk.d !== undefined) return false; // Never accept private key material!
  const xBytes = base64UrlToBytes(jwk.x);
  const yBytes = base64UrlToBytes(jwk.y);
  return Boolean(xBytes && xBytes.length === 32 && yBytes && yBytes.length === 32);
}

export function sanitizePublicJwk(jwk: PublicJwkEC): PublicJwkEC {
  return {
    kty: 'EC',
    crv: 'P-256',
    x: jwk.x,
    y: jwk.y,
  };
}

export async function computePublicKeyThumbprint(jwk: PublicJwkEC): Promise<string> {
  const canonical = JSON.stringify({ crv: 'P-256', kty: 'EC', x: jwk.x, y: jwk.y });
  return sha256Hex(canonical);
}

export function buildCanonicalProofMessage(params: {
  method: string;
  pathAndQuery: string;
  bodyHashHex: string;
  timestampMs: string;
  nonce: string;
  sessionId: string;
}): string {
  return [
    'ENGI-PROOF-V1',
    params.method.toUpperCase(),
    params.pathAndQuery,
    params.bodyHashHex.toLowerCase(),
    params.timestampMs,
    params.nonce,
    params.sessionId,
  ].join('\n');
}

export function buildChallengeMessage(params: {
  purpose: 'enroll' | 'session';
  uid: string;
  nonce: string;
  publicKeyThumbprint: string;
}): string {
  return [
    'ENGI-CHALLENGE-V1',
    params.purpose,
    params.uid,
    params.nonce,
    params.publicKeyThumbprint,
  ].join('\n');
}

export async function importPublicVerifyKey(jwk: PublicJwkEC): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'jwk',
    {
      kty: 'EC',
      crv: 'P-256',
      x: jwk.x,
      y: jwk.y,
      ext: true,
    },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['verify']
  );
}

export async function verifyEcdsaSignature(
  publicJwk: PublicJwkEC,
  message: string,
  signatureBase64Url: string
): Promise<boolean> {
  const sigBytes = base64UrlToBytes(signatureBase64Url);
  if (!sigBytes || sigBytes.length < 32 || sigBytes.length > 128) {
    return false;
  }
  try {
    const key = await importPublicVerifyKey(publicJwk);
    const data = new TextEncoder().encode(message);
    return await crypto.subtle.verify(
      { name: 'ECDSA', hash: { name: 'SHA-256' } },
      key,
      sigBytes as BufferSource,
      data as BufferSource
    );
  } catch {
    return false;
  }
}

export async function signMessageWithDeviceKey(
  privateKey: CryptoKey,
  message: string
): Promise<string> {
  const data = new TextEncoder().encode(message);
  const sig = await crypto.subtle.sign(
    { name: 'ECDSA', hash: { name: 'SHA-256' } },
    privateKey,
    data as BufferSource
  );
  return bytesToBase64Url(new Uint8Array(sig));
}

export function extractProofHeaders(headers: Headers): ProofHeaderValues | null {
  const version = (headers.get(PROOF_HEADERS.VERSION) || '').trim();
  const sessionId = (headers.get(PROOF_HEADERS.SESSION_ID) || '').trim();
  const timestamp = (headers.get(PROOF_HEADERS.TIMESTAMP) || '').trim();
  const nonce = (headers.get(PROOF_HEADERS.NONCE) || '').trim();
  const signature = (headers.get(PROOF_HEADERS.SIGNATURE) || '').trim();

  if (!version || !timestamp || !nonce || !signature) {
    return null;
  }
  return { version, sessionId, timestamp, nonce, signature };
}

export function sanitizeDeviceLabel(raw: string | undefined | null): string {
  if (!raw || typeof raw !== 'string') return 'Unknown Browser';
  const cleaned = raw
    .replace(/[\r\n\t\0<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned || 'Unknown Browser';
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

export function detectFriendlyDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Browser';
  const ua = navigator.userAgent || '';
  let os = 'Unknown OS';
  if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone/i.test(ua)) os = 'iPhone (iOS)';
  else if (/iPad/i.test(ua)) os = 'iPad (iPadOS)';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/CrOS/i.test(ua)) os = 'ChromeOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Safari\//i.test(ua)) browser = 'Safari';

  return sanitizeDeviceLabel(`${browser} on ${os}`);
}
