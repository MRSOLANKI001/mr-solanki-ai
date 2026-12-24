import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildMetaWhatsAppPayload,
  getWhatsAppCloudConfig,
  sanitizeMetaErrorMessage,
  selectDueJobs,
  summarizeWhatsAppQueue,
  validateCreateWhatsAppJobInput,
  verifyCronBearerToken,
  WhatsAppJobStore,
} from './whatsappCloud.ts';

const FIXED_NOW = new Date(2026, 11, 22, 12, 0, 0, 0).getTime();

test('getWhatsAppCloudConfig detects configured vs missing secrets safely', () => {
  const empty = getWhatsAppCloudConfig({});
  assert.equal(empty.configured, false);
  assert.deepEqual(empty.missingVars, ['WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID']);

  const badId = getWhatsAppCloudConfig({
    WHATSAPP_ACCESS_TOKEN: 'tok_test',
    WHATSAPP_PHONE_NUMBER_ID: 'not-digits',
  });
  assert.equal(badId.configured, false);
  assert.deepEqual(badId.missingVars, ['WHATSAPP_PHONE_NUMBER_ID']);

  const valid = getWhatsAppCloudConfig({
    WHATSAPP_ACCESS_TOKEN: 'tok_test',
    WHATSAPP_PHONE_NUMBER_ID: '123456789012345',
    WHATSAPP_GRAPH_VERSION: 'v21.0',
    SCHEDULER_CRON_SECRET: 'cron_secret_123',
  });
  assert.equal(valid.configured, true);
  assert.equal(valid.graphVersion, 'v21.0');
  assert.equal(valid.cronSecret, 'cron_secret_123');
});

test('verifyCronBearerToken checks bearer secret in constant time', () => {
  assert.equal(verifyCronBearerToken('Bearer my_secret', 'my_secret'), true);
  assert.equal(verifyCronBearerToken('Bearer wrong_secret', 'my_secret'), false);
  assert.equal(verifyCronBearerToken('my_secret', 'my_secret'), false);
  assert.equal(verifyCronBearerToken('Bearer my_secret', ''), false);
});

test('validateCreateWhatsAppJobInput normalizes Indian numbers and rejects invalid payloads', () => {
  const valid = validateCreateWhatsAppJobInput(
    {
      clientId: 'sched_abc123',
      recipientName: 'Ramesh',
      to: '9876543210',
      message: 'Good morning',
      scheduledFor: FIXED_NOW + 10 * 60_000,
    },
    FIXED_NOW
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.value.to, '919876543210');
    assert.equal(valid.value.message, 'Good morning');
  }

  const badPhone = validateCreateWhatsAppJobInput(
    { to: '123', message: 'Hi', scheduledFor: FIXED_NOW + 60_000 },
    FIXED_NOW
  );
  assert.equal(badPhone.ok, false);

  const badTemplate = validateCreateWhatsAppJobInput(
    {
      to: '9876543210',
      templateName: 'Bad Template!',
      scheduledFor: FIXED_NOW + 60_000,
    },
    FIXED_NOW
  );
  assert.equal(badTemplate.ok, false);

  const past = validateCreateWhatsAppJobInput(
    { to: '9876543210', message: 'Late', scheduledFor: FIXED_NOW - 60 * 60_000 },
    FIXED_NOW
  );
  assert.equal(past.ok, false);
});

test('buildMetaWhatsAppPayload produces valid text and template payloads', () => {
  const textPayload = buildMetaWhatsAppPayload({
    to: '919876543210',
    message: 'Meeting at 5 PM',
  });
  assert.equal(textPayload.messaging_product, 'whatsapp');
  assert.equal(textPayload.type, 'text');
  assert.deepEqual(textPayload.text, { preview_url: false, body: 'Meeting at 5 PM' });

  const tplPayload = buildMetaWhatsAppPayload({
    to: '919876543210',
    message: 'Tomorrow 9 AM',
    templateName: 'appointment_reminder',
    templateLang: 'en_US',
  });
  assert.equal(tplPayload.type, 'template');
  assert.equal((tplPayload.template as { name: string }).name, 'appointment_reminder');
});

test('WhatsAppJobStore persists, selects due jobs, and sends via Meta Graph API cleanly', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-store-'));
  try {
    const store = new WhatsAppJobStore(tmpDir);
    const job = store.upsertJob({
      clientId: 'sched_1',
      recipientName: 'Mummy',
      to: '919825012345',
      message: 'Reached safely',
      scheduledFor: FIXED_NOW - 1000,
    });

    assert.equal(selectDueJobs(store.listJobs(), FIXED_NOW).length, 1);

    const reloadedStore = new WhatsAppJobStore(tmpDir);
    assert.equal(reloadedStore.listJobs().length, 1);

    const config = getWhatsAppCloudConfig({
      WHATSAPP_ACCESS_TOKEN: 'tok_live_test',
      WHATSAPP_PHONE_NUMBER_ID: '109876543210987',
    });

    let calledUrl = '';
    const mockFetch: typeof fetch = async (input) => {
      calledUrl = String(input);
      return new Response(JSON.stringify({ messages: [{ id: 'wamid.test123' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const result = await reloadedStore.processDueJobs(config, FIXED_NOW, mockFetch);
    assert.equal(result.sent, 1);
    assert.equal(result.failed, 0);
    assert.equal(calledUrl, 'https://graph.facebook.com/v21.0/109876543210987/messages');

    const updated = reloadedStore.getJob(job.id);
    assert.equal(updated?.status, 'sent');
    assert.equal(updated?.providerMessageId, 'wamid.test123');

    const summary = summarizeWhatsAppQueue(reloadedStore.listJobs(), config);
    assert.equal(summary.sentCount, 1);
    assert.equal(summary.queuedCount, 0);

    assert.match(
      sanitizeMetaErrorMessage(400, { error: { code: 131047, message: 'Re-engagement message' } }),
      /24-hour/i
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
