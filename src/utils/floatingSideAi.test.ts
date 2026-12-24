import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPipWindowCss,
  buildSideAiGuide,
  clampSideOrbPosition,
  detectSplitScreenPlatform,
  getSideActionLabels,
  supportsDocumentPip,
} from './floatingSideAi.ts';

test('clampSideOrbPosition bounds vertical position safely inside viewport', () => {
  assert.equal(clampSideOrbPosition(5), 16);
  assert.equal(clampSideOrbPosition(99), 80);
  assert.equal(clampSideOrbPosition(47.4), 47);
  assert.equal(clampSideOrbPosition(Number.NaN), 62);
});

test('detectSplitScreenPlatform identifies android, ios, and desktop accurately', () => {
  assert.equal(
    detectSplitScreenPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/130.0'),
    'android'
  );
  assert.equal(
    detectSplitScreenPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'),
    'ios'
  );
  assert.equal(
    detectSplitScreenPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0'),
    'desktop'
  );
});

test('supportsDocumentPip returns true only when requestWindow function is present', () => {
  assert.equal(supportsDocumentPip({}), false);
  assert.equal(supportsDocumentPip({ documentPictureInPicture: {} }), false);
  assert.equal(
    supportsDocumentPip({
      documentPictureInPicture: { requestWindow: async () => ({}) },
    }),
    true
  );
});

test('buildSideAiGuide gives honest localized instructions for all platforms', () => {
  const androidGu = buildSideAiGuide('android', 'gu-IN', 'YouTube');
  assert.ok(androidGu.steps.length >= 2);
  assert.ok(androidGu.subtitle.includes('YouTube'));
  assert.ok(androidGu.limitationNote.includes('Split Screen'));

  const desktopEn = buildSideAiGuide('desktop', 'en-US', 'WhatsApp');
  assert.ok(desktopEn.title.toLowerCase().includes('floating'));
  assert.ok(desktopEn.subtitle.includes('WhatsApp'));

  const iosHi = buildSideAiGuide('ios', 'hi-IN', 'Instagram');
  assert.ok(iosHi.steps.length >= 2);
  assert.ok(iosHi.subtitle.includes('Instagram'));
});

test('getSideActionLabels and buildPipWindowCss return valid localized strings and styles', () => {
  const gu = getSideActionLabels('gu-IN');
  const en = getSideActionLabels('en-US');
  assert.notEqual(gu.orbLabel, en.orbLabel);
  assert.ok(gu.listening.length > 0);

  const css = buildPipWindowCss();
  assert.ok(css.includes('#060D1F'));
  assert.ok(css.includes('#E5C158'));
});
