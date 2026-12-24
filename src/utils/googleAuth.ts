import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { isAndroidWebView } from './ownerAccess';

export const GOOGLE_BASIC_SCOPES = [
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
] as const;

export const GOOGLE_SHEETS_SCOPES = [
  ...GOOGLE_BASIC_SCOPES,
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
] as const;

export const GOOGLE_SCOPES = GOOGLE_SHEETS_SCOPES;

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Keep basic Sign-In strictly non-sensitive (name + email only) so users aren't asked for Sheets/Drive access
// unless they explicitly open Google Sheets Workspace.
const basicProvider = new GoogleAuthProvider();
for (const scope of GOOGLE_BASIC_SCOPES) {
  basicProvider.addScope(scope);
}
basicProvider.setCustomParameters({ prompt: 'select_account' });

const sheetsProvider = new GoogleAuthProvider();
for (const scope of GOOGLE_SHEETS_SCOPES) {
  sheetsProvider.addScope(scope);
}
sheetsProvider.setCustomParameters({ prompt: 'select_account' });

// Keep OAuth access tokens strictly in JS memory — never in localStorage/sessionStorage.
let cachedAccessToken: string | null = null;

export class GoogleAuthExpiredError extends Error {
  constructor(message = 'Your Google permission expired. Please sign in again to continue.') {
    super(message);
    this.name = 'GoogleAuthExpiredError';
  }
}

export function initGoogleAuth(
  onAuthSuccess: (user: User) => void,
  onAuthFailure: () => void
) {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      onAuthSuccess(user);
    } else {
      cachedAccessToken = null;
      onAuthFailure();
    }
  });
}

export async function signInWithGoogleAccount(includeSheetsScopes = false): Promise<{
  user: User;
  accessToken: string | null;
}> {
  if (isAndroidWebView()) {
    const err = new Error('Google sign-in is blocked inside the Android APK viewer. Please tap "Open in Chrome" to sign in securely.');
    (err as Error & { code?: string }).code = 'auth/webview-unsupported';
    throw err;
  }
  const result = await signInWithPopup(
    auth,
    includeSheetsScopes ? sheetsProvider : basicProvider
  );
  if (includeSheetsScopes) {
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedAccessToken = credential?.accessToken ?? null;
  } else {
    cachedAccessToken = null;
  }
  return { user: result.user, accessToken: cachedAccessToken };
}

export function clearGoogleAccessToken(): void {
  cachedAccessToken = null;
}

export function formatGoogleAuthError(
  err: unknown,
  hostname: string = typeof window !== 'undefined' ? window.location.hostname : ''
): string {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
  const host = hostname || 'this domain';

  switch (code) {
    case 'auth/unauthorized-domain':
      return `Google Sign-In blocked: "${host}" is not in Authorized domains yet. Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains (project: ${firebaseConfig.projectId}).`;
    case 'auth/operation-not-allowed':
      return `Google Sign-In is turned off for project "${firebaseConfig.projectId}". Enable Google under Firebase Console → Authentication → Sign-in method.`;
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in was cancelled. Tap the button again to connect.';
    case 'auth/webview-unsupported':
      return 'Google blocks sign-in inside the Android APK screen. Tap "Open in Chrome" below to sign in to your Owner account securely.';
    case 'auth/popup-blocked':
      return 'Pop-up was blocked by your browser. Please allow pop-ups and try again.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to Google. Check your internet and try again.';
    case 'auth/account-exists-with-different-credential':
      return 'This email is already linked with another sign-in method.';
    default:
      if (code) {
        return `Google sign-in failed (${code}). Please try again.`;
      }
      if (err instanceof Error && err.message.trim()) {
        return err.message.slice(0, 180);
      }
      return 'Could not complete Google sign-in. Please try again.';
  }
}

export function getGoogleAccessToken(): string | null {
  return cachedAccessToken;
}

export async function signOutGoogleAccount(): Promise<void> {
  cachedAccessToken = null;
  await auth.signOut();
}
