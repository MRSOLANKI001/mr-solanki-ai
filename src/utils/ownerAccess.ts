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
  };
}
