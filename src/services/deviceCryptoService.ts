/**
 * Browser-side cryptographic device identity & cross-tab session coordination.
 *
 * Security invariants:
 * - Generates an ECDSA P-256 key pair where the private key is NON-EXTRACTABLE (`extractable: false`).
 * - Stores the private `CryptoKey` in a dedicated IndexedDB database (`EngiDeviceSecurityDB`)
 *   separate from student study progress (`EngiPremiumLocalDB_uid_<uid>`).
 * - Never exports or transmits the private key.
 * - Fails explicitly if Web Crypto or IndexedDB is unavailable (no insecure fallback).
 */

import {
  buildCanonicalProofMessage,
  buildChallengeMessage,
  computePublicKeyThumbprint,
  DEVICE_PROOF_VERSION,
  generateSecureNonce,
  PROOF_HEADERS,
  sanitizePublicJwk,
  sha256Hex,
  signMessageWithDeviceKey,
  type PublicJwkEC,
} from '../utils/deviceProof';

const DEVICE_KEY_DB_NAME = 'EngiDeviceSecurityDB';
const DEVICE_KEY_STORE = 'device_keys';
const DEVICE_KEY_DB_VERSION = 1;
const SESSION_HANDLE_PREFIX = 'engi_active_session_v1:';
const BROADCAST_CHANNEL_NAME = 'engi-auth-session-v1';

export interface StoredDeviceKeyRecord {
  uid: string;
  privateKey: CryptoKey;
  publicKeyJwk: PublicJwkEC;
  publicKeyThumbprint: string;
  createdAt: string;
}

export interface ActiveSessionHandle {
  uid: string;
  sessionId: string;
  sessionVersion: number;
  updatedAt: string;
}

export type SessionBroadcastEvent =
  | { type: 'session_created'; uid: string; sessionId: string; sessionVersion: number }
  | { type: 'session_logout'; uid: string }
  | { type: 'session_replaced'; uid: string; message?: string };

export function isDeviceCryptoSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.crypto !== 'undefined' &&
    typeof window.crypto.subtle !== 'undefined' &&
    typeof window.indexedDB !== 'undefined'
  );
}

function openDeviceKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isDeviceCryptoSupported()) {
      reject(new Error('This browser does not support Web Crypto and IndexedDB required for device verification.'));
      return;
    }
    const req = window.indexedDB.open(DEVICE_KEY_DB_NAME, DEVICE_KEY_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DEVICE_KEY_STORE)) {
        db.createObjectStore(DEVICE_KEY_STORE, { keyPath: 'uid' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Unable to open secure device key storage.'));
  });
}

export async function getStoredDeviceKey(uid: string): Promise<StoredDeviceKeyRecord | null> {
  if (!uid || !isDeviceCryptoSupported()) return null;
  const db = await openDeviceKeyDb();
  try {
    return await new Promise<StoredDeviceKeyRecord | null>((resolve, reject) => {
      const tx = db.transaction(DEVICE_KEY_STORE, 'readonly');
      const store = tx.objectStore(DEVICE_KEY_STORE);
      const req = store.get(uid);
      req.onsuccess = () => {
        const res = req.result as StoredDeviceKeyRecord | undefined;
        resolve(res && res.privateKey && res.publicKeyJwk ? res : null);
      };
      req.onerror = () => reject(req.error || new Error('Unable to read device key.'));
    });
  } finally {
    db.close();
  }
}

async function putStoredDeviceKey(record: StoredDeviceKeyRecord): Promise<void> {
  const db = await openDeviceKeyDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DEVICE_KEY_STORE, 'readwrite');
      const store = tx.objectStore(DEVICE_KEY_STORE);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Unable to save device key.'));
    });
  } finally {
    db.close();
  }
}

export async function deleteStoredDeviceKey(uid: string): Promise<void> {
  if (!uid || !isDeviceCryptoSupported()) return;
  const db = await openDeviceKeyDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DEVICE_KEY_STORE, 'readwrite');
      const store = tx.objectStore(DEVICE_KEY_STORE);
      store.delete(uid);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Unable to remove device key.'));
    });
  } finally {
    db.close();
  }
}

/**
 * Retrieves the existing non-extractable ECDSA P-256 device key for this UID,
 * or generates and stores one ONLY if no key currently exists.
 * Never overwrites an existing local key on failed or retried enrollment.
 */
export async function getOrCreateCandidateKey(uid: string): Promise<StoredDeviceKeyRecord> {
  if (!isDeviceCryptoSupported()) {
    throw new Error(
      'Your browser does not support Web Crypto and IndexedDB. Please use an up-to-date Chrome, Edge, Safari, or Firefox browser.'
    );
  }
  const existing = await getStoredDeviceKey(uid);
  if (existing) {
    return existing;
  }

  // CRITICAL: extractable = false ensures the private key can NEVER be exported from Web Crypto
  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign', 'verify']
  );

  // Export ONLY the public key JWK for server registration
  const rawPub = (await crypto.subtle.exportKey('jwk', keyPair.publicKey)) as PublicJwkEC;
  const publicKeyJwk = sanitizePublicJwk(rawPub);
  const publicKeyThumbprint = await computePublicKeyThumbprint(publicKeyJwk);

  const record: StoredDeviceKeyRecord = {
    uid,
    privateKey: keyPair.privateKey,
    publicKeyJwk,
    publicKeyThumbprint,
    createdAt: new Date().toISOString(),
  };

  await putStoredDeviceKey(record);
  return record;
}

/**
 * Safe wrapper preserving backward compatibility.
 * Never silently overwrites an existing stored key unless the caller explicitly
 * passes `allowReplaceAfterServerReset: true` after server confirmation.
 */
export async function ensureDeviceKeyPair(
  uid: string,
  options: { allowReplaceAfterServerReset?: boolean } = {}
): Promise<StoredDeviceKeyRecord> {
  if (!options.allowReplaceAfterServerReset) {
    return getOrCreateCandidateKey(uid);
  }
  if (!isDeviceCryptoSupported()) {
    throw new Error(
      'Your browser does not support Web Crypto and IndexedDB. Please use an up-to-date Chrome, Edge, Safari, or Firefox browser.'
    );
  }
  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign', 'verify']
  );
  const rawPub = (await crypto.subtle.exportKey('jwk', keyPair.publicKey)) as PublicJwkEC;
  const publicKeyJwk = sanitizePublicJwk(rawPub);
  const publicKeyThumbprint = await computePublicKeyThumbprint(publicKeyJwk);
  const record: StoredDeviceKeyRecord = {
    uid,
    privateKey: keyPair.privateKey,
    publicKeyJwk,
    publicKeyThumbprint,
    createdAt: new Date().toISOString(),
  };
  await putStoredDeviceKey(record);
  return record;
}

export async function signChallengeWithStoredKey(
  record: StoredDeviceKeyRecord,
  purpose: 'enroll' | 'session',
  nonce: string
): Promise<string> {
  const message = buildChallengeMessage({
    purpose,
    uid: record.uid,
    nonce,
    publicKeyThumbprint: record.publicKeyThumbprint,
  });
  return signMessageWithDeviceKey(record.privateKey, message);
}

export async function buildRequestProofHeaders(params: {
  record: StoredDeviceKeyRecord;
  sessionId: string;
  method: string;
  urlOrPath: string;
  body?: BodyInit | null;
}): Promise<Record<string, string>> {
  const url = new URL(params.urlOrPath, typeof window !== 'undefined' ? window.location.origin : 'https://localhost');
  const pathAndQuery = `${url.pathname}${url.search}`;
  const method = params.method.toUpperCase();

  let bodyBytes: Uint8Array | string = '';
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS' && params.body !== undefined && params.body !== null) {
    if (typeof params.body === 'string') {
      bodyBytes = params.body;
    } else if (params.body instanceof ArrayBuffer) {
      bodyBytes = new Uint8Array(params.body);
    } else if (ArrayBuffer.isView(params.body)) {
      bodyBytes = new Uint8Array(params.body.buffer, params.body.byteOffset, params.body.byteLength);
    } else if (params.body instanceof Blob) {
      bodyBytes = new Uint8Array(await params.body.arrayBuffer());
    } else {
      bodyBytes = String(params.body);
    }
  }

  const bodyHashHex = await sha256Hex(bodyBytes);
  const timestamp = String(Date.now());
  const nonce = generateSecureNonce(24);
  const canonical = buildCanonicalProofMessage({
    method,
    pathAndQuery,
    bodyHashHex,
    timestampMs: timestamp,
    nonce,
    sessionId: params.sessionId,
  });
  const signature = await signMessageWithDeviceKey(params.record.privateKey, canonical);

  return {
    [PROOF_HEADERS.VERSION]: DEVICE_PROOF_VERSION,
    [PROOF_HEADERS.SESSION_ID]: params.sessionId,
    [PROOF_HEADERS.TIMESTAMP]: timestamp,
    [PROOF_HEADERS.NONCE]: nonce,
    [PROOF_HEADERS.SIGNATURE]: signature,
  };
}

// Active non-secret session handle (useless without non-extractable private key + Firebase ID token).
// Kept per-UID so multiple tabs of the SAME registered browser share one active session cleanly.
export function getStoredSessionHandle(uid: string): ActiveSessionHandle | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    const raw = window.localStorage.getItem(`${SESSION_HANDLE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveSessionHandle>;
    if (typeof parsed.sessionId !== 'string' || !parsed.sessionId) return null;
    return {
      uid,
      sessionId: parsed.sessionId,
      sessionVersion: Number(parsed.sessionVersion || 1),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveStoredSessionHandle(handle: ActiveSessionHandle): void {
  if (typeof window === 'undefined' || !handle.uid) return;
  try {
    window.localStorage.setItem(`${SESSION_HANDLE_PREFIX}${handle.uid}`, JSON.stringify(handle));
  } catch {
    // ignore storage quota failures
  }
}

export function clearStoredSessionHandle(uid: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.removeItem(`${SESSION_HANDLE_PREFIX}${uid}`);
  } catch {
    // ignore
  }
}

let sharedChannel: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof window.BroadcastChannel === 'undefined') {
    return null;
  }
  if (!sharedChannel) {
    sharedChannel = new window.BroadcastChannel(BROADCAST_CHANNEL_NAME);
  }
  return sharedChannel;
}

export function broadcastSessionEvent(event: SessionBroadcastEvent): void {
  try {
    getChannel()?.postMessage(event);
  } catch {
    // ignore broadcast errors in restricted browsing contexts
  }
}

export function subscribeSessionEvents(listener: (event: SessionBroadcastEvent) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const ch = getChannel();
  const onMessage = (ev: MessageEvent) => {
    const data = ev.data as SessionBroadcastEvent | undefined;
    if (data && typeof data === 'object' && typeof data.type === 'string' && typeof data.uid === 'string') {
      listener(data);
    }
  };
  ch?.addEventListener('message', onMessage);

  // Fallback for browsers where storage events sync tabs
  const onStorage = (ev: StorageEvent) => {
    if (!ev.key || !ev.key.startsWith(SESSION_HANDLE_PREFIX)) return;
    const uid = ev.key.slice(SESSION_HANDLE_PREFIX.length);
    if (!ev.newValue) {
      listener({ type: 'session_logout', uid });
      return;
    }
    try {
      const parsed = JSON.parse(ev.newValue) as ActiveSessionHandle;
      if (parsed.sessionId) {
        listener({
          type: 'session_created',
          uid,
          sessionId: parsed.sessionId,
          sessionVersion: parsed.sessionVersion || 1,
        });
      }
    } catch {
      // ignore
    }
  };
  window.addEventListener('storage', onStorage);

  return () => {
    ch?.removeEventListener('message', onMessage);
    window.removeEventListener('storage', onStorage);
  };
}
