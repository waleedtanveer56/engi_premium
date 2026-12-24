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
  fetchProtectedCourseBootstrap,
  registerSessionInvalidationListener,
  verifyServerSession,
  type ProtectedCourseBootstrap,
  type ServerAuthSession,
} from '../services/authApiClient';
import { activateStudentStorage, deactivateStudentStorage } from '../storage/db';
import { getStudentProfile, saveStudentProfile } from '../storage/preferences';
import type { StudentProfile } from '../types';
import { shiftLocalDateKey } from '../utils/date';

export type AuthStatus =
  | 'loading'
  | 'unauthenticated'
  | 'unverified'
  | 'access_denied'
  | 'session_expired'
  | 'authorized';

export interface AccessDenialInfo {
  code: string;
  message: string;
  email?: string;
}

interface AuthContextValue {
  status: AuthStatus;
  firebaseUser: User | null;
  session: ServerAuthSession | null;
  courseBootstrap: ProtectedCourseBootstrap | null;
  studentProfile: StudentProfile | null;
  denialInfo: AccessDenialInfo | null;
  authError: string | null;
  clearAuthError: () => void;
  setStudentProfileState: (profile: StudentProfile) => void;
  loginWithEmail: (email: string, password: string) => Promise<boolean>;
  resendVerificationEmail: () => Promise<{ ok: boolean; message: string }>;
  refreshVerificationStatus: () => Promise<AuthStatus>;
  changeUnverifiedEmail: (newEmail: string, currentPassword?: string) => Promise<{ ok: boolean; message: string }>;
  sendPasswordReset: (email: string) => Promise<{ ok: boolean; message: string }>;
  recheckApproval: () => Promise<AuthStatus>;
  logout: () => Promise<void>;
  getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const PRE_VERIFIED_ADMIN_EMAIL = 'waleedtanveer56@gmail.com';

function isPreVerifiedAdminEmail(email: string | null | undefined): boolean {
  return (email || '').trim().toLowerCase() === PRE_VERIFIED_ADMIN_EMAIL;
}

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

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [session, setSession] = useState<ServerAuthSession | null>(null);
  const [courseBootstrap, setCourseBootstrap] = useState<ProtectedCourseBootstrap | null>(null);
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(null);
  const [denialInfo, setDenialInfo] = useState<AccessDenialInfo | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const authFlowEpoch = useRef(0);

  const lockProtectedMemory = useCallback(() => {
    setSession(null);
    setCourseBootstrap(null);
    setStudentProfile(null);
    deactivateStudentStorage();
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const evaluateUser = useCallback(
    async (user: User | null, options: { forceRefreshToken?: boolean; reloadUser?: boolean } = {}): Promise<AuthStatus> => {
      const epoch = ++authFlowEpoch.current;

      if (!user) {
        lockProtectedMemory();
        setFirebaseUser(null);
        setDenialInfo(null);
        setStatus('unauthenticated');
        return 'unauthenticated';
      }

      setFirebaseUser(user);

      // Reload user from Firebase to detect email verification changes, account disabling, or token revocation
      if (options.reloadUser !== false) {
        try {
          await user.reload();
        } catch (err) {
          if (authFlowEpoch.current !== epoch) return 'loading';
          const code =
            typeof err === 'object' && err !== null && 'code' in err
              ? String((err as { code?: unknown }).code)
              : '';
          lockProtectedMemory();
          if (code === 'auth/user-disabled') {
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
            await signOut(auth).catch(() => {});
            setDenialInfo({
              code: 'TOKEN_EXPIRED',
              message: 'Your session expired or was revoked. Please sign in again.',
              email: user.email || undefined,
            });
            setStatus('session_expired');
            return 'session_expired';
          }
          // Transient network failure while reloading: proceed carefully to server verification below
        }
      }

      if (authFlowEpoch.current !== epoch) return 'loading';

      const refreshedUser = auth.currentUser || user;
      setFirebaseUser(refreshedUser);

      if (!refreshedUser.emailVerified && !isPreVerifiedAdminEmail(refreshedUser.email)) {
        lockProtectedMemory();
        setDenialInfo(null);
        setStatus('unverified');
        return 'unverified';
      }

      try {
        const verifiedSession = await verifyServerSession(Boolean(options.forceRefreshToken));
        if (authFlowEpoch.current !== epoch) return 'loading';

        const bootstrap = await fetchProtectedCourseBootstrap();
        if (authFlowEpoch.current !== epoch) return 'loading';

        await activateStudentStorage(refreshedUser.uid);
        if (authFlowEpoch.current !== epoch) return 'loading';

        const profile = ensureUidStudentProfile(refreshedUser, verifiedSession);
        setSession(verifiedSession);
        setCourseBootstrap(bootstrap);
        setStudentProfile(profile);
        setDenialInfo(null);
        setAuthError(null);
        setStatus('authorized');
        return 'authorized';
      } catch (err) {
        if (authFlowEpoch.current !== epoch) return 'loading';
        lockProtectedMemory();

        if (err instanceof AuthApiError) {
          if (err.code === 'EMAIL_NOT_VERIFIED' && !isPreVerifiedAdminEmail(refreshedUser.email)) {
            setStatus('unverified');
            return 'unverified';
          }
          if (err.status === 401) {
            setDenialInfo({
              code: err.code,
              message: err.message,
              email: refreshedUser.email || undefined,
            });
            await signOut(auth).catch(() => {});
            setStatus('session_expired');
            return 'session_expired';
          }
          setDenialInfo({
            code: err.code,
            message: err.message,
            email: err.email || refreshedUser.email || undefined,
          });
          setStatus('access_denied');
          return 'access_denied';
        }

        setDenialInfo({
          code: 'VERIFICATION_FAILED',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to verify student approval with the server. Check your connection and retry.',
          email: refreshedUser.email || undefined,
        });
        setStatus('access_denied');
        return 'access_denied';
      }
    },
    [lockProtectedMemory]
  );

  // Listen to global API invalidations (e.g., mid-session token expiry or admin revocation)
  useEffect(() => {
    registerSessionInvalidationListener(({ status: httpStatus, code, message, email }) => {
      lockProtectedMemory();
      setDenialInfo({ code, message, email });
      if (code === 'EMAIL_NOT_VERIFIED') {
        setStatus('unverified');
      } else if (httpStatus === 401 || code === 'TOKEN_EXPIRED' || code === 'TOKEN_INVALID') {
        void signOut(auth).catch(() => {});
        setStatus('session_expired');
      } else {
        setStatus('access_denied');
      }
    });
    return () => registerSessionInvalidationListener(null);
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

  // Revalidate active session when tab regains focus or periodically (catches revocation/expiry)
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
      } catch (err) {
        if (err instanceof AuthApiError) {
          lockProtectedMemory();
          setDenialInfo({
            code: err.code,
            message: err.message,
            email: err.email || current.email || undefined,
          });
          if (err.status === 401) {
            await signOut(auth).catch(() => {});
            setStatus('session_expired');
          } else {
            setStatus('access_denied');
          }
        }
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void recheck();
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    const intervalId = window.setInterval(() => void recheck(), 10 * 60 * 1000);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(intervalId);
    };
  }, [status, lockProtectedMemory]);

  const loginWithEmail = useCallback(
    async (email: string, password: string): Promise<boolean> => {
      setAuthError(null);
      setDenialInfo(null);
      try {
        const cred = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
        const resultStatus = await evaluateUser(cred.user, { forceRefreshToken: true, reloadUser: true });
        return resultStatus === 'authorized';
      } catch (err) {
        setAuthError(mapFirebaseAuthError(err));
        return false;
      }
    },
    [evaluateUser]
  );

  const resendVerificationEmail = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    const current = auth.currentUser;
    if (!current) {
      return { ok: false, message: 'No active unverified user session found. Please sign in again.' };
    }
    if (isPreVerifiedAdminEmail(current.email)) {
      return {
        ok: true,
        message: 'This administrator email is already treated as verified. No verification email is needed.',
      };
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
    lockProtectedMemory();
    setDenialInfo(null);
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
        authError,
        clearAuthError,
        setStudentProfileState: setStudentProfile,
        loginWithEmail,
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
