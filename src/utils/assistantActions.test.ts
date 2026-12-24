import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAndroidIntentUrl,
  buildCallAction,
  buildOpenAppAction,
  formatWhatsAppDigits,
  normalizePhoneNumber,
  parseLocalVoiceCommand,
  planActionLaunch,
} from './assistantActions';
import type { SavedContact } from '../types/chat';

const CONTACTS: SavedContact[] = [
  { id: 'c1', name: 'Papa', phone: '9876543210' },
  { id: 'c2', name: 'Mummy', phone: '+91 91234 56789' },
];

test('normalizes phone numbers and WhatsApp country-coded digits', () => {
  assert.equal(normalizePhoneNumber('+91 98765-43210'), '+919876543210');
  assert.equal(formatWhatsAppDigits('98765 43210'), '919876543210');
  assert.equal(formatWhatsAppDigits('+1 415 555 2671'), '14155552671');
});

test('parses open-app commands in English, Romanized Gujarati, Unicode Gujarati, and Hindi', () => {
  const r1 = parseLocalVoiceCommand('Open YouTube', CONTACTS, 'en-US');
  assert.equal(r1?.action.type, 'open_app');
  assert.equal(r1?.action.targetUrl, 'https://www.youtube.com');
  assert.ok(r1?.action.androidIntentUrl?.includes('package=com.google.android.youtube'));

  const r2 = parseLocalVoiceCommand('WhatsApp khol', CONTACTS, 'gu-IN');
  assert.equal(r2?.action.type, 'open_app');
  assert.equal(r2?.action.appKey, 'whatsapp');

  const r2b = parseLocalVoiceCommand('WhatsApp open kar', CONTACTS, 'gu-IN');
  assert.equal(r2b?.action.type, 'open_app');
  assert.equal(r2b?.action.appKey, 'whatsapp');

  const r2c = parseLocalVoiceCommand('YouTube khol de.', CONTACTS, 'gu-IN');
  assert.equal(r2c?.action.type, 'open_app');
  assert.equal(r2c?.action.appKey, 'youtube');

  const r2d = parseLocalVoiceCommand('Mr Solanki YouTube open kr', CONTACTS, 'gu-IN');
  assert.equal(r2d?.action.type, 'open_app');
  assert.equal(r2d?.action.appKey, 'youtube');

  const r2e = parseLocalVoiceCommand('યુટ્યુબ ઓપન કરો', CONTACTS, 'gu-IN');
  assert.equal(r2e?.action.type, 'open_app');
  assert.equal(r2e?.action.appKey, 'youtube');

  const r2f = parseLocalVoiceCommand('ઓપન ઇન્સ્ટાગ્રામ', CONTACTS, 'gu-IN');
  assert.equal(r2f?.action.type, 'open_app');
  assert.equal(r2f?.action.appKey, 'instagram');

  const r2g = parseLocalVoiceCommand('Instagram', CONTACTS, 'en-US');
  assert.equal(r2g?.action.type, 'open_app');
  assert.equal(r2g?.action.appKey, 'instagram');

  const r3 = parseLocalVoiceCommand('ઇન્સ્ટાગ્રામ ખોલો', CONTACTS, 'gu-IN');
  assert.equal(r3?.action.type, 'open_app');
  assert.equal(r3?.action.targetUrl, 'https://www.instagram.com');

  const r4 = parseLocalVoiceCommand('गूगल मैप्स खोलो', CONTACTS, 'hi-IN');
  assert.equal(r4?.action.type, 'open_app');
  assert.equal(r4?.action.targetUrl, 'https://www.google.com/maps');

  const domain = buildOpenAppAction('wikipedia.org', 'en-US');
  assert.equal(domain.action.targetUrl, 'https://wikipedia.org');

  const intent = buildAndroidIntentUrl('https://www.youtube.com', 'com.google.android.youtube');
  assert.ok(intent?.startsWith('intent://www.youtube.com#Intent;'));
  assert.ok(intent?.includes('S.browser_fallback_url=https%3A%2F%2Fwww.youtube.com'));

  const waIntent = buildAndroidIntentUrl('https://wa.me/', 'com.whatsapp', 'whatsapp', 'send');
  assert.equal(
    waIntent,
    'intent://send#Intent;scheme=whatsapp;package=com.whatsapp;S.browser_fallback_url=https%3A%2F%2Fwa.me%2F;end'
  );
});

test('parses Gujarati STT spellings, colloquial open verbs, prefix open verbs, and custom Android schemes', () => {
  const gujWa = parseLocalVoiceCommand('વ્હોટ્સએપ ઓપન કરો', CONTACTS, 'gu-IN');
  assert.equal(gujWa?.action.type, 'open_app');
  assert.equal(gujWa?.action.appKey, 'whatsapp');
  assert.ok(gujWa?.action.androidIntentUrl?.includes('scheme=whatsapp;package=com.whatsapp'));

  const gujYt = parseLocalVoiceCommand('યુટ્યુબ ખોલી આપો', CONTACTS, 'gu-IN');
  assert.equal(gujYt?.action.type, 'open_app');
  assert.equal(gujYt?.action.appKey, 'youtube');

  const gujIg = parseLocalVoiceCommand('ઈન્સ્ટાગ્રામ ચાલુ કરો', CONTACTS, 'gu-IN');
  assert.equal(gujIg?.action.type, 'open_app');
  assert.equal(gujIg?.action.appKey, 'instagram');

  const romWa = parseLocalVoiceCommand('WhatsApp open krde', CONTACTS, 'gu-IN');
  assert.equal(romWa?.action.type, 'open_app');
  assert.equal(romWa?.action.appKey, 'whatsapp');

  const romYt = parseLocalVoiceCommand('Mr Solanki YouTube kholvanu che', CONTACTS, 'gu-IN');
  assert.equal(romYt?.action.type, 'open_app');
  assert.equal(romYt?.action.appKey, 'youtube');

  const prefixPhonePe = parseLocalVoiceCommand('open kar PhonePe', CONTACTS, 'gu-IN');
  assert.equal(prefixPhonePe?.action.type, 'open_app');
  assert.equal(prefixPhonePe?.action.appKey, 'phonepe');
  assert.ok(prefixPhonePe?.action.androidIntentUrl?.includes('scheme=phonepe;package=com.phonepe.app'));

  const naturalSentence = parseLocalVoiceCommand('mara phone ma Instagram chalu kar', CONTACTS, 'gu-IN');
  assert.equal(naturalSentence?.action.type, 'open_app');
  assert.equal(naturalSentence?.action.appKey, 'instagram');

  const singularSetting = parseLocalVoiceCommand('Setting open kar', CONTACTS, 'gu-IN');
  assert.equal(singularSetting?.action.type, 'app_control');
  assert.equal(singularSetting?.action.controlCommand, 'open_settings');
});

test('parses English-STT accent mishearings of Gujarati/Hindi open-app commands safely', () => {
  const openCar = parseLocalVoiceCommand('YouTube open car', CONTACTS, 'en-US');
  assert.equal(openCar?.action.type, 'open_app');
  assert.equal(openCar?.action.appKey, 'youtube');

  const ytCoal = parseLocalVoiceCommand('YouTube coal', CONTACTS, 'en-US');
  assert.equal(ytCoal?.action.type, 'open_app');
  assert.equal(ytCoal?.action.appKey, 'youtube');

  const igCold = parseLocalVoiceCommand('Instagram cold', CONTACTS, 'en-US');
  assert.equal(igCold?.action.type, 'open_app');
  assert.equal(igCold?.action.appKey, 'instagram');

  const waHole = parseLocalVoiceCommand('WhatsApp hole', CONTACTS, 'en-US');
  assert.equal(waHole?.action.type, 'open_app');
  assert.equal(waHole?.action.appKey, 'whatsapp');

  const phonePeCall = parseLocalVoiceCommand('PhonePe call', CONTACTS, 'en-US');
  assert.equal(phonePeCall?.action.type, 'open_app');
  assert.equal(phonePeCall?.action.appKey, 'phonepe');

  const openWhatsUp = parseLocalVoiceCommand("open what's up", CONTACTS, 'en-US');
  assert.equal(openWhatsUp?.action.type, 'open_app');
  assert.equal(openWhatsUp?.action.appKey, 'whatsapp');

  // Plain conversational greeting should NOT open WhatsApp
  const plainGreeting = parseLocalVoiceCommand("what's up", CONTACTS, 'en-US');
  assert.equal(plainGreeting, null);
});

test('parses call commands for direct numbers, saved contacts, and unsaved contacts', () => {
  const direct = parseLocalVoiceCommand('Call 9876543210', CONTACTS, 'en-US');
  assert.equal(direct?.action.type, 'make_call');
  assert.equal(direct?.action.targetUrl, 'tel:9876543210');

  const savedGujarati = parseLocalVoiceCommand('Papa ne call kar', CONTACTS, 'gu-IN');
  assert.equal(savedGujarati?.action.type, 'make_call');
  assert.equal(savedGujarati?.action.phoneNumber, '9876543210');
  assert.equal(savedGujarati?.action.targetUrl, 'tel:9876543210');

  const unsaved = buildCallAction('Rahul', CONTACTS, 'en-US');
  assert.equal(unsaved.action.type, 'make_call');
  assert.equal(unsaved.action.needsPhoneNumber, true);
  assert.equal(unsaved.action.contactName, 'Rahul');
});

test('parses WhatsApp messaging, YouTube playback, Maps, Timers, Notes, and App Controls', () => {
  const wa = parseLocalVoiceCommand('Papa ne whatsapp kar ke Hu 10 minute ma aavu chu', CONTACTS, 'gu-IN');
  assert.equal(wa?.action.type, 'send_whatsapp');
  assert.ok(wa?.action.targetUrl?.startsWith('https://wa.me/919876543210?text='));

  const yt = parseLocalVoiceCommand('YouTube par Gujarati garba chalav', CONTACTS, 'gu-IN');
  assert.equal(yt?.action.type, 'play_youtube');
  assert.ok(yt?.action.targetUrl?.includes('youtube.com/results'));

  const timer = parseLocalVoiceCommand('2 minute no timer lagav', CONTACTS, 'gu-IN');
  assert.equal(timer?.action.type, 'set_timer');
  assert.equal(timer?.action.durationSeconds, 120);

  const note = parseLocalVoiceCommand('Remind me to buy milk', CONTACTS, 'en-US');
  assert.equal(note?.action.type, 'add_note');
  assert.equal(note?.action.noteText, 'buy milk');

  const settings = parseLocalVoiceCommand('Settings khol', CONTACTS, 'gu-IN');
  assert.equal(settings?.action.type, 'app_control');
  assert.equal(settings?.action.controlCommand, 'open_settings');

  const normalQuestion = parseLocalVoiceCommand('What is the capital of Gujarat?', CONTACTS, 'en-US');
  assert.equal(normalQuestion, null);
});

test('parses additional Romanized Gujarati open-app verb forms including kholvu/kholav/krine', () => {
  for (const phrase of [
    'YouTube kholvu',
    'Instagram kholav',
    'WhatsApp kholavi de',
    'PhonePe open krine aap',
    'Meesho open kri de',
    'Flipkart kholavnh',
  ]) {
    const parsed = parseLocalVoiceCommand(phrase, CONTACTS, 'gu-IN');
    assert.equal(parsed?.action.type, 'open_app', `Expected open_app for: ${phrase}`);
    assert.ok(parsed?.action.targetUrl, `Expected targetUrl for: ${phrase}`);
  }
});

test('planActionLaunch uses same-tab navigation for standalone desktop/mobile async and voice commands instead of blocked _blank clicks', () => {
  const ytUrl = 'https://www.youtube.com';
  const ytIntent = buildAndroidIntentUrl(ytUrl, 'com.google.android.youtube');

  // Desktop standalone voice command -> location_assign (never silently-blocked _blank)
  assert.deepEqual(
    planActionLaunch(ytUrl, true, ytIntent, {
      inIframe: false,
      onAndroid: false,
      hasUserGesture: true,
      initiatedByVoice: true,
    }),
    {
      mode: 'location_assign',
      url: ytUrl,
      openInNewTab: false,
      launched: true,
      needsManualTap: false,
    }
  );

  // Desktop standalone async AI response -> location_assign (never silently-blocked _blank)
  assert.deepEqual(
    planActionLaunch(ytUrl, true, ytIntent, {
      inIframe: false,
      onAndroid: false,
      hasUserGesture: false,
      initiatedByVoice: false,
    }),
    {
      mode: 'location_assign',
      url: ytUrl,
      openInNewTab: false,
      launched: true,
      needsManualTap: false,
    }
  );

  // Android standalone direct tap -> native intent:// deep link
  assert.deepEqual(
    planActionLaunch(ytUrl, true, ytIntent, {
      inIframe: false,
      onAndroid: true,
      hasUserGesture: true,
      initiatedByVoice: false,
    }),
    {
      mode: 'anchor',
      url: ytIntent,
      openInNewTab: false,
      launched: true,
      needsManualTap: false,
    }
  );

  // Android standalone voice -> https location_assign (never async intent://)
  assert.deepEqual(
    planActionLaunch(ytUrl, true, ytIntent, {
      inIframe: false,
      onAndroid: true,
      hasUserGesture: true,
      initiatedByVoice: true,
    }),
    {
      mode: 'location_assign',
      url: ytUrl,
      openInNewTab: false,
      launched: true,
      needsManualTap: false,
    }
  );

  // Desktop standalone direct tap -> new tab anchor click
  assert.deepEqual(
    planActionLaunch(ytUrl, true, ytIntent, {
      inIframe: false,
      onAndroid: false,
      hasUserGesture: true,
      initiatedByVoice: false,
    }),
    {
      mode: 'anchor',
      url: ytUrl,
      openInNewTab: true,
      launched: true,
      needsManualTap: false,
    }
  );

  // Iframe preview pane -> never overwrite iframe with location_assign, request manual tap
  assert.deepEqual(
    planActionLaunch(ytUrl, true, ytIntent, {
      inIframe: true,
      onAndroid: true,
      hasUserGesture: false,
      initiatedByVoice: false,
    }),
    {
      mode: 'anchor',
      url: ytUrl,
      openInNewTab: true,
      launched: false,
      needsManualTap: true,
    }
  );

  // Async native tel: protocol -> location_assign fallback
  assert.deepEqual(
    planActionLaunch('tel:+919876543210', false, undefined, {
      inIframe: false,
      onAndroid: false,
      hasUserGesture: false,
      initiatedByVoice: false,
    }),
    {
      mode: 'location_assign',
      url: 'tel:+919876543210',
      openInNewTab: false,
      launched: true,
      needsManualTap: true,
    }
  );

  // Desktop voice command while Floating Side AI PiP is open -> keep host tab alive via _blank anchor
  assert.deepEqual(
    planActionLaunch(ytUrl, true, ytIntent, {
      inIframe: false,
      onAndroid: false,
      hasUserGesture: true,
      initiatedByVoice: true,
      keepHostAlive: true,
    }),
    {
      mode: 'anchor',
      url: ytUrl,
      openInNewTab: true,
      launched: false,
      needsManualTap: true,
    }
  );
});

