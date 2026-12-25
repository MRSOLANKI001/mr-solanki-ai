import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_APP_NAME,
  DEFAULT_PIN,
  appendMessageToSession,
  createSession,
  deleteSessionById,
  deriveSessionTitle,
  detectTextLanguage,
  isFourDigitPin,
  sanitizeStoredSessions,
  sanitizeStoredSettings,
  shouldAutoSpeakReply,
  shouldRequirePinOnLaunch,
  stripMarkdownForSpeech,
  validatePinAttempt,
  validatePinChange,
} from './storage';

test('PIN validation accepts exact 4-digit match and rejects invalid attempts', () => {
  assert.equal(isFourDigitPin('1234'), true);
  assert.equal(isFourDigitPin('123'), false);
  assert.equal(isFourDigitPin('12ab'), false);
  assert.equal(validatePinAttempt('1234', DEFAULT_PIN), true);
  assert.equal(validatePinAttempt('0000', DEFAULT_PIN), false);
  assert.equal(validatePinAttempt('123', DEFAULT_PIN), false);
});

test('PIN change validation checks current PIN, format, and confirmation match', () => {
  const wrongCurrent = validatePinChange('9999', '5678', '5678', '1234');
  assert.equal(wrongCurrent.valid, false);
  assert.match(wrongCurrent.error ?? '', /Current PIN/);

  const badFormat = validatePinChange('1234', '56', '56', '1234');
  assert.equal(badFormat.valid, false);

  const mismatch = validatePinChange('1234', '5678', '8765', '1234');
  assert.equal(mismatch.valid, false);

  const success = validatePinChange('1234', '5678', '5678', '1234');
  assert.equal(success.valid, true);
});

test('Session creation, title derivation, message appending, and deletion', () => {
  const session = createSession('s1', 1000);
  assert.equal(session.title, 'New Conversation');

  const updated = appendMessageToSession(session, {
    id: 'm1',
    role: 'user',
    content: 'Explain quantum computing simply for a beginner in 3 steps',
    timestamp: 2000,
    language: 'en-US',
  });
  assert.equal(updated.messages.length, 1);
  assert.equal(updated.updatedAt, 2000);
  assert.ok(updated.title.endsWith('...'));
  assert.ok(updated.title.length <= 44);

  const afterReply = appendMessageToSession(updated, {
    id: 'm2',
    role: 'assistant',
    content: 'Here is a simple explanation.',
    timestamp: 3000,
  });
  assert.equal(afterReply.title, updated.title);
  assert.equal(afterReply.messages.length, 2);

  const remaining = deleteSessionById([afterReply, createSession('s2', 4000)], 's1');
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].id, 's2');
});

test('Language script detection identifies Gujarati, Hindi, and falls back to English', () => {
  assert.equal(detectTextLanguage('નમસ્તે, તમે કેમ છો?', 'en-US'), 'gu-IN');
  assert.equal(detectTextLanguage('नमस्ते, आप कैसे हैं?', 'en-US'), 'hi-IN');
  assert.equal(detectTextLanguage('Hello, how are you today?', 'en-US'), 'en-US');
  assert.equal(detectTextLanguage('12345', 'gu-IN'), 'gu-IN');
});

test('stripMarkdownForSpeech removes markdown syntax cleanly', () => {
  const cleaned = stripMarkdownForSpeech(
    '### Greeting\n**Hello** from `MR SOLANKI AI`!\n- Item one\n- [Read more](https://example.com)'
  );
  assert.equal(cleaned, 'Greeting Hello from MR SOLANKI AI! Item one Read more');
});

test('Storage sanitizers recover gracefully from corrupt or partial JSON', () => {
  const settings = sanitizeStoredSettings({
    appName: '  ',
    customLogo: 'javascript:alert(1)',
    pin: 'abc',
    language: 'fr-FR',
    autoSpeak: true,
  });
  assert.equal(settings.appName, DEFAULT_APP_NAME);
  assert.equal(settings.customLogo, null);
  assert.equal(settings.pin, DEFAULT_PIN);
  assert.equal(settings.language, 'en-US');
  assert.equal(settings.autoSpeak, true);
  assert.equal(settings.ownerPinEnabled, false);
  assert.equal(settings.skipPinOnLaunch, true);
  assert.equal(shouldRequirePinOnLaunch(settings), false);

  const legacySettings = sanitizeStoredSettings({ skipPinOnLaunch: false });
  assert.equal(legacySettings.ownerPinEnabled, false);
  assert.equal(legacySettings.skipPinOnLaunch, true);
  assert.equal(shouldRequirePinOnLaunch(legacySettings), false);

  const ownerLocked = sanitizeStoredSettings({ ownerPinEnabled: true, skipPinOnLaunch: false });
  assert.equal(ownerLocked.ownerPinEnabled, true);
  assert.equal(shouldRequirePinOnLaunch(ownerLocked), true);

  const sessions = sanitizeStoredSessions([
    null,
    { id: 'bad' },
    {
      id: 'good-1',
      title: 'Test',
      createdAt: 100,
      updatedAt: 200,
      messages: [{ id: 'm1', role: 'user', content: 'Hi', timestamp: 200 }],
    },
    {
      id: 'good-2',
      title: 'Newer',
      createdAt: 150,
      updatedAt: 500,
      messages: [],
    },
  ]);
  assert.equal(sessions.length, 2);
  assert.equal(sessions[0].id, 'good-2');
  assert.equal(deriveSessionTitle('   '), 'New Conversation');
});

test('shouldAutoSpeakReply always speaks for voice inputs and follows autoSpeak for typed inputs', () => {
  assert.equal(shouldAutoSpeakReply(true, false), true);
  assert.equal(shouldAutoSpeakReply(true, true), true);
  assert.equal(shouldAutoSpeakReply(false, true), true);
  assert.equal(shouldAutoSpeakReply(false, false), false);
});

