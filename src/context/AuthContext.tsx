import {
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  verifyBeforeUpdateEmail,
  type User,
} from 'firebase/auth';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { auth, mapFirebaseAuthError } from '../lib/firebase';
import {
  AuthApiError,
  createOrRotateDeviceSession,
  enrollCurrentDevice,
  fetchProtectedCourseBootstrap,
  fetchProtectedCourseBundle,
  logoutDeviceSessionOnServer,
  registerSessionInvalidationListener,
  verifyServerSession,
  type DeviceEnforcementMode,
  type ProtectedCourseBootstrap,
  type ServerAuthSession,
} from '../services/authApiClient';
import {
  broadcastSessionEvent,
  clearStoredSessionHandle,
  getStoredDeviceKey,
  getStoredSessionHandle,
  isDeviceCryptoSupported,
  subscribeSessionEvents,
} from '../services/deviceCryptoService';
import {
  clearProtectedCourseBundle,
  setProtectedCourseBundle,
} from '../services/protectedContentStore';
import { activateStudentStorage, deactivateStudentStorage } from '../storage/db';
import { getStudentProfile, saveStudentProfile } from '../storage/preferences';
import type { StudentProfile } from '../types';
import { shiftLocalDateKey } from '../utils/date';
import { detectFriendlyDeviceLabel } from '../utils/deviceProof';

export type AuthStatus =
  | 'loading'
  | 'unauthenticated'
  | 'unverified'
  | 'access_denied'
  | 'session_expired'
  | 'device_registration_required'
  | 'device_blocked'
  | 'device_lost'
  | 'service_unavailable'
  | 'authorized';

export interface AccessDenialInfo {
  code: string;
  message: string;
  email?: string;
  registeredDeviceLabel?: string | null;
  lastActiveAt?: string | null;
}

export interface DeviceSecurityState {
  enforcementMode: DeviceEnforcementMode;
  requireEnrollmentCode: boolean;
  requireAdminDevice: boolean;
  hasPendingEnrollmentCode: boolean;
  isAdminBootstrapEligible: boolean;
  adminBootstrapEnabled: boolean;
  adminBootstrapExpired: boolean;
  hasRegisteredDevice: boolean;
  registeredDeviceLabel: string | null;
  registeredAt: string | null;
  lastActiveAt: string | null;
  detectedDeviceLabel: string;
  cryptoSupported: boolean;
  compatibilityError: string | null;
}

interface AuthContextValue {
  status: AuthStatus;
  firebaseUser: User | null;
  session: ServerAuthSession | null;
  courseBootstrap: ProtectedCourseBootstrap | null;
  studentProfile: StudentProfile | null;
  denialInfo: AccessDenialInfo | null;
  deviceInfo: DeviceSecurityState | null;
  authError: string | null;
  clearAuthError: () => void;
  setStudentProfileState: (profile: StudentProfile) => void;
  loginWithEmail: (email: string, password: string) => Promise<boolean>;
  registerCurrentDevice: (
    enrollmentCode?: string,
    options?: { adminBootstrapSecret?: string }
  ) => Promise<{ ok: boolean; message?: string; code?: string }>;
  reauthAdminWithPassword: (password: string) => Promise<{ ok: boolean; message: string }>;
  resendVerificationEmail: () => Promise<{ ok: boolean; message: string }>;
  refreshVerificationStatus: () => Promise<AuthStatus>;
  changeUnverifiedEmail: (newEmail: string, currentPassword?: string) => Promise<{ ok: boolean; message: string }>;
  sendPasswordReset: (email: string) => Promise<{ ok: boolean; message: string }>;
  recheckApproval: () => Promise<AuthStatus>;
  logout: () => Promise<void>;
  getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function ensureUidStudentProfile(user: User, session: ServerAuthSession): StudentProfile {
  const existing = getStudentProfile();
  const now = new Date().toISOString();
  const displayName =
    user.displayName?.trim() ||
    session.user.name?.trim() ||
    existing?.fullName ||
    session.user.email.split('@')[0];

  if (existing) {
    const updated: StudentProfile = {
      ...existing,
      uid: user.uid,
      email: session.user.email,
      fullName: existing.fullName || displayName,
      lastActiveAt: now,
    };
    saveStudentProfile(updated);
    return updated;
  }

  const created: StudentProfile = {
    uid: user.uid,
    email: session.user.email,
    fullName: displayName,
    crn: 'UNSET',
    createdAt: now,
    lastActiveAt: now,
    targetExamDate: shiftLocalDateKey(56),
    dailyTargetMinutes: 45,
    studyPace: 'eight-week',
  };
  saveStudentProfile(created);
  return created;
}

function buildDeviceInfo(session: ServerAuthSession): DeviceSecurityState {
  const cryptoSupported = isDeviceCryptoSupported();
  return {
    enforcementMode: session.enforcementMode ?? 'observe',
    requireEnrollmentCode: Boolean(session.requireEnrollmentCode),
    requireAdminDevice: session.requireAdminDevice !== false,
    hasPendingEnrollmentCode: Boolean(
      session.hasPendingEnrollmentCode ?? session.device?.hasPendingEnrollmentCode
    ),
    isAdminBootstrapEligible: Boolean(session.isAdminBootstrapEligible),
    adminBootstrapEnabled: Boolean(session.adminBootstrapEnabled),
    adminBootstrapExpired: Boolean(session.adminBootstrapExpired),
    hasRegisteredDevice: Boolean(session.device?.hasRegisteredDevice),
    registeredDeviceLabel: session.device?.deviceLabel ?? null,
    registeredAt: session.device?.registeredAt ?? null,
    lastActiveAt: session.device?.lastActiveAt ?? null,
    detectedDeviceLabel: detectFriendlyDeviceLabel(),
    cryptoSupported,
    compatibilityError: cryptoSupported
      ? null
      : 'Your browser does not support Web Crypto and IndexedDB security storage. Please update to a modern Chrome, Safari, Edge, or Firefox browser.',
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [session, setSession] = useState<ServerAuthSession | null>(null);
  const [courseBootstrap, setCourseBootstrap] = useState<ProtectedCourseBootstrap | null>(null);
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(null);
  const [denialInfo, setDenialInfo] = useState<AccessDenialInfo | null>(null);
  const [deviceInfo, setDeviceInfo] = useState<DeviceSecurityState | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const authFlowEpoch = useRef(0);

  const lockProtectedMemory = useCallback(() => {
    setSession(null);
    setCourseBootstrap(null);
    setStudentProfile(null);
    clearProtectedCourseBundle();
    deactivateStudentStorage();
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const hydrateAuthorizedWorkspace = useCallback(
    async (
      refreshedUser: User,
      verifiedSession: ServerAuthSession,
      epoch: number
    ): Promise<AuthStatus> => {
      const [bootstrap, bundle] = await Promise.all([
        fetchProtectedCourseBootstrap(),
        fetchProtectedCourseBundle(),
      ]);
      if (authFlowEpoch.current !== epoch) return 'loading';

      setProtectedCourseBundle(bundle);
      await activateStudentStorage(refreshedUser.uid);
      if (authFlowEpoch.current !== epoch) return 'loading';

      const profile = ensureUidStudentProfile(refreshedUser, verifiedSession);
      setSession(verifiedSession);
      setDeviceInfo(buildDeviceInfo(verifiedSession));
      setCourseBootstrap(bootstrap);
      setStudentProfile(profile);
      setDenialInfo(null);
      setAuthError(null);
      setStatus('authorized');
      return 'authorized';
    },
    []
  );

  const handleAuthApiError = useCallback(
    async (err: AuthApiError, email?: string): Promise<AuthStatus> => {
      lockProtectedMemory();

      if (err.code === 'EMAIL_NOT_VERIFIED') {
        setStatus('unverified');
        return 'unverified';
      }

      if (err.code === 'DEVICE_SERVICE_UNAVAILABLE' || err.status === 503) {
        setDenialInfo({
          code: err.code,
          message:
            err.message ||
            'Device verification is temporarily unavailable. Please try again in a few moments.',
          email,
        });
        setStatus('service_unavailable');
        return 'service_unavailable';
      }

      if (
        err.code === 'DEVICE_MISMATCH' ||
        err.code === 'DEVICE_ALREADY_REGISTERED' ||
        err.code === 'DEVICE_PROOF_INVALID'
      ) {
        setDenialInfo({
          code: err.code,
          message: err.message || 'This account is already registered on another device.',
          email,
          registeredDeviceLabel: err.registeredDeviceLabel,
          lastActiveAt: err.lastActiveAt,
        });
        setStatus('device_blocked');
        return 'device_blocked';
      }

      if (err.code === 'DEVICE_KEY_MISSING') {
        setDenialInfo({
          code: err.code,
          message:
            err.message ||
            'This browser no longer holds the registered security key for your account.',
          email,
          registeredDeviceLabel: err.registeredDeviceLabel,
          lastActiveAt: err.lastActiveAt,
        });
        setStatus('device_lost');
        return 'device_lost';
      }

      if (err.code === 'DEVICE_NOT_REGISTERED') {
        setDenialInfo({
          code: err.code,
          message: err.message || 'Register this device to access Engi Premium.',
          email,
        });
        setStatus('device_registration_required');
        return 'device_registration_required';
      }

      if (err.code === 'SESSION_REPLACED' || err.code === 'SESSION_EXPIRED') {
        const uid = auth.currentUser?.uid;
        if (uid) {
          clearStoredSessionHandle(uid);
          broadcastSessionEvent({
            type: 'session_replaced',
            uid,
            message: err.message,
          });
        }
        setDenialInfo({
          code: err.code,
          message:
            err.message ||
            'Your session was signed out because another login or administrator action occurred.',
          email,
        });
        await signOut(auth).catch(() => {});
        setStatus('session_expired');
        return 'session_expired';
      }

      if (err.status === 401) {
        setDenialInfo({
          code: err.code,
          message: err.message,
          email,
        });
        await signOut(auth).catch(() => {});
        setStatus('session_expired');
        return 'session_expired';
      }

      setDenialInfo({
        code: err.code,
        message: err.message,
        email: err.email || email,
      });
      setStatus('access_denied');
      return 'access_denied';
    },
    [lockProtectedMemory]
  );

  const evaluateUser = useCallback(
    async (
      user: User | null,
      options: {
        forceRefreshToken?: boolean;
        reloadUser?: boolean;
        forceNewSession?: boolean;
      } = {}
    ): Promise<AuthStatus> => {
      const epoch = ++authFlowEpoch.current;

      if (!user) {
        lockProtectedMemory();
        setFirebaseUser(null);
        setDeviceInfo(null);
        setDenialInfo(null);
        setStatus('unauthenticated');
        return 'unauthenticated';
      }

      setFirebaseUser(user);

      // Reload user from Firebase to detect email verification changes, disabling, or token revocation
      if (options.reloadUser !== false) {
        try {
          await user.reload();
        } catch (err) {
          if (authFlowEpoch.current !== epoch) return 'loading';
          const code =
            typeof err === 'object' && err !== null && 'code' in err
              ? String((err as { code?: unknown }).code)
              : '';
          if (code === 'auth/user-disabled') {
            lockProtectedMemory();
            setDenialInfo({
              code: 'ACCOUNT_DISABLED',
              message: 'This account has been disabled by the course administrator.',
              email: user.email || undefined,
            });
            await signOut(auth).catch(() => {});
            setStatus('access_denied');
            return 'access_denied';
          }
          if (code === 'auth/user-token-revoked' || code === 'auth/invalid-user-token') {
            lockProtectedMemory();
            await signOut(auth).catch(() => {});
            setDenialInfo({
              code: 'TOKEN_EXPIRED',
              message: 'Your session expired or was revoked. Please sign in again.',
              email: user.email || undefined,
            });
            setStatus('session_expired');
            return 'session_expired';
          }
          // Transient reload failure: continue cautiously to server verification
        }
      }

      if (authFlowEpoch.current !== epoch) return 'loading';

      const refreshedUser = auth.currentUser || user;
      setFirebaseUser(refreshedUser);

      if (!refreshedUser.emailVerified) {
        lockProtectedMemory();
        setDenialInfo(null);
        setStatus('unverified');
        return 'unverified';
      }

      try {
        const verifiedSession = await verifyServerSession(Boolean(options.forceRefreshToken));
        if (authFlowEpoch.current !== epoch) return 'loading';

        const nextDeviceInfo = buildDeviceInfo(verifiedSession);
        setDeviceInfo(nextDeviceInfo);

        const mode = verifiedSession.enforcementMode ?? 'observe';
        const requireAdminDevice = verifiedSession.requireAdminDevice !== false;
        const enforceDeviceForThisUser =
          mode !== 'off' || (requireAdminDevice && verifiedSession.isAdmin);
        const hasRegisteredDevice = Boolean(verifiedSession.device?.hasRegisteredDevice);

        // Enforce single-device verification for students (per rollout mode) and independently for admins
        if (enforceDeviceForThisUser) {
          if (hasRegisteredDevice) {
            if (!isDeviceCryptoSupported()) {
              lockProtectedMemory();
              setDenialInfo({
                code: 'CRYPTO_UNSUPPORTED',
                message: nextDeviceInfo.compatibilityError || 'Browser does not support device security.',
                email: refreshedUser.email || undefined,
                registeredDeviceLabel: verifiedSession.device?.deviceLabel,
                lastActiveAt: verifiedSession.device?.lastActiveAt,
              });
              setStatus('device_blocked');
              return 'device_blocked';
            }

            const keyRecord = await getStoredDeviceKey(refreshedUser.uid);
            if (authFlowEpoch.current !== epoch) return 'loading';

            if (!keyRecord) {
              lockProtectedMemory();
              setDenialInfo({
                code: 'DEVICE_KEY_MISSING',
                message:
                  'This account is registered to a browser security key that is not present on this device or browser profile.',
                email: refreshedUser.email || undefined,
                registeredDeviceLabel: verifiedSession.device?.deviceLabel,
                lastActiveAt: verifiedSession.device?.lastActiveAt,
              });
              setStatus('device_lost');
              return 'device_lost';
            }

            const existingHandle = getStoredSessionHandle(refreshedUser.uid);
            const needsSessionRotation =
              Boolean(options.forceNewSession) ||
              !existingHandle ||
              !verifiedSession.deviceProofVerified;

            if (needsSessionRotation) {
              await createOrRotateDeviceSession();
              if (authFlowEpoch.current !== epoch) return 'loading';
            }
          } else if (mode === 'enforce' || (requireAdminDevice && verifiedSession.isAdmin)) {
            lockProtectedMemory();
            setSession(verifiedSession);
            setDenialInfo(null);
            setStatus('device_registration_required');
            return 'device_registration_required';
          }
        }

        return await hydrateAuthorizedWorkspace(refreshedUser, verifiedSession, epoch);
      } catch (err) {
        if (authFlowEpoch.current !== epoch) return 'loading';

        if (err instanceof AuthApiError) {
          return await handleAuthApiError(err, refreshedUser.email || undefined);
        }

        lockProtectedMemory();
        setDenialInfo({
          code: 'VERIFICATION_FAILED',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to verify student approval with the server. Check your connection and retry.',
          email: refreshedUser.email || undefined,
        });
        setStatus('service_unavailable');
        return 'service_unavailable';
      }
    },
    [handleAuthApiError, hydrateAuthorizedWorkspace, lockProtectedMemory]
  );

  // Listen to global API invalidations (e.g., mid-session token expiry, revocation, device mismatch, session replacement)
  useEffect(() => {
    registerSessionInvalidationListener(({ status: httpStatus, code, message, email, registeredDeviceLabel, lastActiveAt }) => {
      lockProtectedMemory();
      setDenialInfo({ code, message, email, registeredDeviceLabel, lastActiveAt });

      if (code === 'EMAIL_NOT_VERIFIED') {
        setStatus('unverified');
      } else if (
        code === 'DEVICE_MISMATCH' ||
        code === 'DEVICE_ALREADY_REGISTERED' ||
        code === 'DEVICE_PROOF_INVALID'
      ) {
        setStatus('device_blocked');
      } else if (code === 'DEVICE_NOT_REGISTERED') {
        setStatus('device_registration_required');
      } else if (code === 'DEVICE_SERVICE_UNAVAILABLE' || httpStatus === 503) {
        setStatus('service_unavailable');
      } else if (code === 'SESSION_REPLACED' || code === 'SESSION_EXPIRED') {
        const uid = auth.currentUser?.uid;
        if (uid) clearStoredSessionHandle(uid);
        void signOut(auth).catch(() => {});
        setStatus('session_expired');
      } else if (httpStatus === 401 || code === 'TOKEN_EXPIRED' || code === 'TOKEN_INVALID') {
        void signOut(auth).catch(() => {});
        setStatus('session_expired');
      } else {
        setStatus('access_denied');
      }
    });
    return () => registerSessionInvalidationListener(null);
  }, [lockProtectedMemory]);

  // Coordinate same-browser tabs so logout or session replacement updates sibling tabs cleanly
  useEffect(() => {
    return subscribeSessionEvents((event) => {
      const currentUid = auth.currentUser?.uid;
      if (!currentUid || event.uid !== currentUid) return;

      if (event.type === 'session_logout') {
        lockProtectedMemory();
        setStatus('unauthenticated');
      } else if (event.type === 'session_replaced') {
        lockProtectedMemory();
        setDenialInfo({
          code: 'SESSION_REPLACED',
          message: event.message || 'This session was replaced by a newer sign-in.',
          email: auth.currentUser?.email || undefined,
        });
        void signOut(auth).catch(() => {});
        setStatus('session_expired');
      }
    });
  }, [lockProtectedMemory]);

  // Subscribe to Firebase auth state on mount & reload
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user) {
        void evaluateUser(null);
      } else {
        setStatus('loading');
        void evaluateUser(user, { forceRefreshToken: true, reloadUser: true });
      }
    });
    return () => unsubscribe();
  }, [evaluateUser]);

  // Revalidate active session when tab regains focus or periodically (catches revocation/expiry/session replacement)
  useEffect(() => {
    if (status !== 'authorized') return;

    const recheck = async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const current = auth.currentUser;
      if (!current) {
        lockProtectedMemory();
        setStatus('session_expired');
        return;
      }
      try {
        await current.reload();
        const freshSession = await verifyServerSession(false);
        setSession(freshSession);
        setDeviceInfo(buildDeviceInfo(freshSession));
      } catch (err) {
        if (err instanceof AuthApiError) {
          // Do not kick students out on transient 503 during background check
          if (err.status === 503 || err.code === 'DEVICE_SERVICE_UNAVAILABLE') {
            return;
          }
          await handleAuthApiError(err, current.email || undefined);
        }
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void recheck();
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    const intervalId = window.setInterval(() => void recheck(), 5 * 60 * 1000);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(intervalId);
    };
  }, [status, lockProtectedMemory, handleAuthApiError]);

  const loginWithEmail = useCallback(
    async (email: string, password: string): Promise<boolean> => {
      setAuthError(null);
      setDenialInfo(null);
      try {
        const cred = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
        const resultStatus = await evaluateUser(cred.user, {
          forceRefreshToken: true,
          reloadUser: true,
          forceNewSession: true,
        });
        return resultStatus === 'authorized';
      } catch (err) {
        setAuthError(mapFirebaseAuthError(err));
        return false;
      }
    },
    [evaluateUser]
  );

  const registerCurrentDevice = useCallback(
    async (
      enrollmentCode?: string,
      options?: { adminBootstrapSecret?: string }
    ): Promise<{ ok: boolean; message?: string; code?: string }> => {
      const current = auth.currentUser;
      if (!current) {
        return { ok: false, code: 'UNAUTHENTICATED', message: 'Please sign in first.' };
      }
      if (!isDeviceCryptoSupported()) {
        return {
          ok: false,
          code: 'CRYPTO_UNSUPPORTED',
          message:
            'Your browser does not support Web Crypto and IndexedDB security storage. Please use a modern browser.',
        };
      }
      const epoch = ++authFlowEpoch.current;
      try {
        await enrollCurrentDevice(enrollmentCode, options);
        if (authFlowEpoch.current !== epoch) return { ok: false, message: 'Request superseded.' };

        const verifiedSession = await verifyServerSession(false);
        if (authFlowEpoch.current !== epoch) return { ok: false, message: 'Request superseded.' };

        await hydrateAuthorizedWorkspace(current, verifiedSession, epoch);
        return { ok: true };
      } catch (err) {
        if (err instanceof AuthApiError) {
          if (err.code === 'DEVICE_MISMATCH' || err.code === 'DEVICE_ALREADY_REGISTERED') {
            await handleAuthApiError(err, current.email || undefined);
          }
          return { ok: false, code: err.code, message: err.message };
        }
        return {
          ok: false,
          code: 'ENROLLMENT_FAILED',
          message: err instanceof Error ? err.message : 'Unable to register this device right now.',
        };
      }
    },
    [handleAuthApiError, hydrateAuthorizedWorkspace]
  );

  const reauthAdminWithPassword = useCallback(
    async (password: string): Promise<{ ok: boolean; message: string }> => {
      const current = auth.currentUser;
      if (!current || !current.email) {
        return { ok: false, message: 'No active administrator session found.' };
      }
      try {
        const cred = EmailAuthProvider.credential(current.email, password);
        await reauthenticateWithCredential(current, cred);
        // Force refresh ID token so the server receives a fresh auth_time claim
        await current.getIdToken(true);
        return { ok: true, message: 'Identity confirmed. You may now complete this sensitive action.' };
      } catch (err) {
        return { ok: false, message: mapFirebaseAuthError(err) };
      }
    },
    []
  );

  const resendVerificationEmail = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    const current = auth.currentUser;
    if (!current) {
      return { ok: false, message: 'No active unverified user session found. Please sign in again.' };
    }
    try {
      await sendEmailVerification(current);
      return {
        ok: true,
        message: `Verification email sent to ${current.email}. Please check your inbox and spam folder.`,
      };
    } catch (err) {
      return { ok: false, message: mapFirebaseAuthError(err) };
    }
  }, []);

  const refreshVerificationStatus = useCallback(async (): Promise<AuthStatus> => {
    const current = auth.currentUser;
    if (!current) {
      setStatus('unauthenticated');
      return 'unauthenticated';
    }
    return evaluateUser(current, { forceRefreshToken: true, reloadUser: true });
  }, [evaluateUser]);

  const changeUnverifiedEmail = useCallback(
    async (newEmail: string, currentPassword?: string): Promise<{ ok: boolean; message: string }> => {
      const current = auth.currentUser;
      const trimmed = newEmail.trim().toLowerCase();
      if (!current) {
        return { ok: false, message: 'No active session found. Please sign in again.' };
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
        return { ok: false, message: 'Please enter a valid new email address.' };
      }
      try {
        if (currentPassword && current.email) {
          const cred = EmailAuthProvider.credential(current.email, currentPassword);
          await reauthenticateWithCredential(current, cred);
        }
        await verifyBeforeUpdateEmail(current, trimmed);
        return {
          ok: true,
          message: `A verification link has been sent to ${trimmed}. Open that link to confirm your new email address, then click Refresh Verification Status.`,
        };
      } catch (err) {
        return { ok: false, message: mapFirebaseAuthError(err) };
      }
    },
    []
  );

  const sendPasswordReset = useCallback(async (email: string): Promise<{ ok: boolean; message: string }> => {
    const trimmed = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
      return { ok: false, message: 'Please enter a valid email address.' };
    }
    try {
      await sendPasswordResetEmail(auth, trimmed);
      return {
        ok: true,
        message: `If an account exists for ${trimmed}, a password reset link has been sent. Please check your inbox and spam folder.`,
      };
    } catch (err) {
      return { ok: false, message: mapFirebaseAuthError(err) };
    }
  }, []);

  const recheckApproval = useCallback(async (): Promise<AuthStatus> => {
    const current = auth.currentUser;
    if (!current) {
      setStatus('unauthenticated');
      return 'unauthenticated';
    }
    setStatus('loading');
    return evaluateUser(current, { forceRefreshToken: true, reloadUser: true });
  }, [evaluateUser]);

  const logout = useCallback(async () => {
    authFlowEpoch.current += 1;
    const uid = auth.currentUser?.uid;
    if (uid) {
      await logoutDeviceSessionOnServer(uid);
    }
    lockProtectedMemory();
    setDenialInfo(null);
    setDeviceInfo(null);
    setAuthError(null);
    await signOut(auth).catch(() => {});
    setFirebaseUser(null);
    setStatus('unauthenticated');
  }, [lockProtectedMemory]);

  const getIdToken = useCallback(async (forceRefresh = false): Promise<string | null> => {
    const current = auth.currentUser;
    if (!current) return null;
    try {
      return await current.getIdToken(forceRefresh);
    } catch {
      return null;
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        status,
        firebaseUser,
        session,
        courseBootstrap,
        studentProfile,
        denialInfo,
        deviceInfo,
        authError,
        clearAuthError,
        setStudentProfileState: setStudentProfile,
        loginWithEmail,
        registerCurrentDevice,
        reauthAdminWithPassword,
        resendVerificationEmail,
        refreshVerificationStatus,
        changeUnverifiedEmail,
        sendPasswordReset,
        recheckApproval,
        logout,
        getIdToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
