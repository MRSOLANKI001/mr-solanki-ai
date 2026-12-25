import assert from 'node:assert/strict';
import test from 'node:test';
import {
  APK_FILE_NAME,
  APK_RELEASE_DOWNLOAD_URL,
  APK_RELEASES_PAGE_URL,
  buildApkSharePageUrl,
  buildApkWhatsAppShareText,
  getApkInstallGuide,
} from './apkDistribution';

test('APK release URLs point to MR-SOLANKI-AI.apk on latest-apk release', () => {
  assert.equal(APK_FILE_NAME, 'MR-SOLANKI-AI.apk');
  assert.ok(APK_RELEASE_DOWNLOAD_URL.endsWith('/releases/download/latest-apk/MR-SOLANKI-AI.apk'));
  assert.ok(APK_RELEASES_PAGE_URL.endsWith('/releases/tag/latest-apk'));
});

test('buildApkSharePageUrl trims trailing slash and appends ?apk=1', () => {
  assert.equal(
    buildApkSharePageUrl('https://mr-solanki-ai.example.com/'),
    'https://mr-solanki-ai.example.com/?apk=1'
  );
  assert.equal(
    buildApkSharePageUrl('https://mr-solanki-ai.example.com'),
    'https://mr-solanki-ai.example.com/?apk=1'
  );
});

test('getApkInstallGuide returns 5 clear steps in en, gu, and hi', () => {
  for (const lang of ['en-US', 'gu-IN', 'hi-IN'] as const) {
    const guide = getApkInstallGuide(lang);
    assert.equal(guide.steps.length, 5);
    assert.ok(guide.downloadBtn.includes('MR-SOLANKI-AI.apk'));
    assert.ok(guide.securityNote.toLowerCase().includes('pin'));
    assert.ok(!guide.securityNote.includes('1234'));
    assert.ok(guide.iosNote.length > 10);
  }
});

test('buildApkWhatsAppShareText includes share page, direct APK URL, and no-PIN note', () => {
  const text = buildApkWhatsAppShareText('MR SOLANKI AI', 'https://mr-solanki-ai.example.com', 'gu-IN');
  assert.ok(text.includes('https://mr-solanki-ai.example.com/?apk=1'));
  assert.ok(text.includes(APK_RELEASE_DOWNLOAD_URL));
  assert.ok(!text.includes('1234'));
});
