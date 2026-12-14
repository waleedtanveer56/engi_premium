import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  setPersistence,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Persist authenticated Firebase sessions across browser reloads cleanly
void setPersistence(auth, browserLocalPersistence).catch(() => {
  // Ignore persistence setup error in restricted storage environments
});

export function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email address or password. Please check your credentials and try again.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account has been disabled by the administrator. Please contact your course coordinator.';
    case 'auth/too-many-requests':
      return 'Too many attempts detected. Please wait a few minutes before trying again.';
    case 'auth/network-request-failed':
      return 'Network connection error while contacting authentication servers. Please check your internet connection.';
    case 'auth/requires-recent-login':
      return 'For your security, please confirm your current password before changing your email address.';
    case 'auth/user-token-expired':
    case 'auth/invalid-user-token':
      return 'Your authentication session has expired. Please sign in again.';
    case 'auth/operation-not-allowed':
      return 'Email and password sign-in is not yet enabled in Firebase Authentication for this project. Please contact the administrator.';
    default:
      if (error instanceof Error && error.message) {
        return error.message.replace(/^Firebase:\s*/i, '').replace(/\s*\(auth\/[^)]+\)\.?$/i, '');
      }
      return 'Authentication could not be completed. Please try again.';
  }
}
