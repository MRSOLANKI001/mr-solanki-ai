import type { AppSettings } from '../types/chat';

export const OWNER_EMAIL = 'manojsolankismr@gmail.com';

export interface AuthAccountLike {
  email?: string | null;
  emailVerified?: boolean;
}

/**
 * Checks whether the signed-in Google account is the verified app owner.
 * Requires emailVerified === true so unverified accounts can never claim owner access.
 */
export function isOwnerAccount(account: AuthAccountLike | null | undefined): boolean {
  if (!account || account.emailVerified !== true || typeof account.email !== 'string') {
    return false;
  }
  return account.email.trim().toLowerCase() === OWNER_EMAIL;
}

/**
 * Preserves owner-protected settings (branding, logo, PIN, skip-PIN) when a
 * non-owner saves their personal voice and contact preferences.
 */
export function mergeOwnerProtectedSettings(
  previous: AppSettings,
  next: AppSettings,
  isOwner: boolean
): AppSettings {
  if (isOwner) {
    return next;
  }
  return {
    ...next,
    appName: previous.appName,
    customLogo: previous.customLogo,
    pin: previous.pin,
    skipPinOnLaunch: previous.skipPinOnLaunch,
    ownerPinEnabled: previous.ownerPinEnabled,
  };
}

/**
 * Detects whether the app is running inside an Android WebView (such as the
 * floating-bubble APK wrapper), where Google blocks OAuth popups.
 */
export function isAndroidWebView(userAgent?: string): boolean {
  const ua =
    userAgent !== undefined
      ? userAgent
      : typeof navigator !== 'undefined'
        ? navigator.userAgent
        : '';
  if (!ua || !/android/i.test(ua)) return false;
  return /;\s*wv\)/i.test(ua);
}

