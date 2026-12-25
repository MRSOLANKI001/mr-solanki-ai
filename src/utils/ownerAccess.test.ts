import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OWNER_EMAIL,
  isAndroidWebView,
  isOwnerAccount,
  mergeOwnerProtectedSettings,
} from './ownerAccess.ts';
import type { AppSettings } from '../types/chat.ts';

const baseSettings: AppSettings = {
  appName: 'MR SOLANKI AI',
  customLogo: 'data:image/png;base64,ownerlogo',
  pin: '4321',
  language: 'gu-IN',
  autoSpeak: true,
  autoSendVoice: true,
  wakeWordEnabled: false,
  skipPinOnLaunch: false,
  ownerPinEnabled: false,
};

test('isOwnerAccount allows verified owner email regardless of casing or spaces', () => {
  assert.equal(
    isOwnerAccount({ email: OWNER_EMAIL, emailVerified: true }),
    true
  );
  assert.equal(
    isOwnerAccount({ email: '  ManojSolankiSMR@Gmail.COM ', emailVerified: true }),
    true
  );
});

test('isOwnerAccount rejects unverified owner email and other accounts', () => {
  assert.equal(isOwnerAccount({ email: OWNER_EMAIL, emailVerified: false }), false);
  assert.equal(isOwnerAccount({ email: OWNER_EMAIL }), false);
  assert.equal(
    isOwnerAccount({ email: 'bonanzabridal123@gmail.com', emailVerified: true }),
    false
  );
  assert.equal(isOwnerAccount(null), false);
  assert.equal(isOwnerAccount(undefined), false);
  assert.equal(isOwnerAccount({ email: '', emailVerified: true }), false);
});

test('mergeOwnerProtectedSettings locks branding and PIN for non-owners while allowing personal preferences', () => {
  const attempted: AppSettings = {
    appName: 'HACKED AI',
    customLogo: null,
    pin: '9999',
    language: 'en-US',
    autoSpeak: false,
    autoSendVoice: false,
    wakeWordEnabled: true,
    skipPinOnLaunch: true,
    ownerPinEnabled: true,
  };

  const result = mergeOwnerProtectedSettings(baseSettings, attempted, false);
  assert.equal(result.appName, 'MR SOLANKI AI');
  assert.equal(result.customLogo, 'data:image/png;base64,ownerlogo');
  assert.equal(result.pin, '4321');
  assert.equal(result.skipPinOnLaunch, false);
  assert.equal(result.ownerPinEnabled, false);
  assert.equal(result.language, 'en-US');
  assert.equal(result.autoSpeak, false);
  assert.equal(result.autoSendVoice, false);
  assert.equal(result.wakeWordEnabled, true);
});

test('mergeOwnerProtectedSettings allows verified owner to update all fields', () => {
  const updated: AppSettings = {
    appName: 'SOLANKI PRO AI',
    customLogo: null,
    pin: '5678',
    language: 'hi-IN',
    autoSpeak: false,
    autoSendVoice: true,
    wakeWordEnabled: true,
    skipPinOnLaunch: false,
    ownerPinEnabled: true,
  };

  assert.deepEqual(mergeOwnerProtectedSettings(baseSettings, updated, true), updated);
});

test('isAndroidWebView detects Android WebView UA accurately without matching Chrome', () => {
  assert.equal(
    isAndroidWebView(
      'Mozilla/5.0 (Linux; Android 14; V2318 Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36'
    ),
    true
  );
  assert.equal(
    isAndroidWebView(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'
    ),
    false
  );
  assert.equal(
    isAndroidWebView(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    ),
    false
  );
  assert.equal(isAndroidWebView(''), false);
});

