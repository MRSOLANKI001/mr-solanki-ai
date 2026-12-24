import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildScheduledLaunchAction,
  combineLocalDateTime,
  formatScheduledCountdown,
  getLocalDateInputValue,
  getLocalTimeInputValue,
  isScheduledMessageDue,
  parseScheduledMessageCommand,
  sanitizeStoredScheduledMessages,
} from './scheduledMessages.ts';
import type { SavedContact } from '../types/chat.ts';

const CONTACTS: SavedContact[] = [
  { id: 'c1', name: 'Ramesh', phone: '9876543210' },
  { id: 'c2', name: 'Mummy', phone: '+91 98250 12345' },
];

const FIXED_NOW = new Date(2026, 11, 22, 10, 0, 0, 0).getTime(); // 22 Dec 2026, 10:00 AM

test('parseScheduledMessageCommand parses Romanized Gujarati, English, and relative times', () => {
  const gu = parseScheduledMessageCommand(
    'Kale savare 9 vage Ramesh ne WhatsApp massage send krjo Good Morning',
    CONTACTS,
    'gu-IN',
    FIXED_NOW
  );
  assert.ok(gu);
  assert.equal(gu.item.channel, 'whatsapp');
  assert.equal(gu.item.recipientName, 'Ramesh');
  assert.equal(gu.item.recipientAddress, '9876543210');
  assert.equal(gu.item.message, 'Good Morning');
  const guDate = new Date(gu.item.scheduledFor);
  assert.equal(guDate.getDate(), 23);
  assert.equal(guDate.getHours(), 9);
  assert.equal(guDate.getMinutes(), 0);

  const rel = parseScheduledMessageCommand(
    '5 minute pachi 9876543210 ne WhatsApp message Hello bhai',
    CONTACTS,
    'gu-IN',
    FIXED_NOW
  );
  assert.ok(rel);
  assert.equal(rel.item.scheduledFor, FIXED_NOW + 5 * 60_000);
  assert.equal(rel.item.recipientAddress, '9876543210');
  assert.equal(rel.item.message, 'Hello bhai');

  const en = parseScheduledMessageCommand(
    'Tomorrow at 7:30 pm send WhatsApp message to Rahul: Meeting at 8',
    CONTACTS,
    'en-US',
    FIXED_NOW
  );
  assert.ok(en);
  assert.equal(en.item.channel, 'whatsapp');
  assert.equal(en.item.recipientName, 'Rahul');
  assert.equal(en.item.message, 'Meeting at 8');
  const enDate = new Date(en.item.scheduledFor);
  assert.equal(enDate.getDate(), 23);
  assert.equal(enDate.getHours(), 19);
  assert.equal(enDate.getMinutes(), 30);

  const sms = parseScheduledMessageCommand(
    '25 Dec 10:15 AM Mummy ne SMS moklo Happy Birthday',
    CONTACTS,
    'gu-IN',
    FIXED_NOW
  );
  assert.ok(sms);
  assert.equal(sms.item.channel, 'sms');
  assert.equal(sms.item.recipientName, 'Mummy');
  assert.equal(sms.item.message, 'Happy Birthday');
  const smsDate = new Date(sms.item.scheduledFor);
  assert.equal(smsDate.getMonth(), 11);
  assert.equal(smsDate.getDate(), 25);
  assert.equal(smsDate.getHours(), 10);
  assert.equal(smsDate.getMinutes(), 15);
});

test('parseScheduledMessageCommand ignores regular immediate commands and live questions', () => {
  assert.equal(parseScheduledMessageCommand('YouTube khol', CONTACTS, 'gu-IN', FIXED_NOW), null);
  assert.equal(
    parseScheduledMessageCommand('Ramesh ne WhatsApp kar', CONTACTS, 'gu-IN', FIXED_NOW),
    null
  );
  assert.equal(
    parseScheduledMessageCommand('Aaj no gold rate ketlo che?', CONTACTS, 'gu-IN', FIXED_NOW),
    null
  );
});

test('buildScheduledLaunchAction generates WhatsApp, SMS, Email, and Other App targets', () => {
  const wa = buildScheduledLaunchAction({
    id: '1',
    channel: 'whatsapp',
    recipientName: 'Ramesh',
    recipientAddress: '9876543210',
    message: 'Hello Sir',
    scheduledFor: FIXED_NOW + 60_000,
    createdAt: FIXED_NOW,
    status: 'pending',
  });
  assert.equal(wa.targetUrl, 'https://wa.me/919876543210?text=Hello%20Sir');
  assert.ok(wa.androidIntentUrl?.includes('com.whatsapp'));

  const sms = buildScheduledLaunchAction({
    id: '2',
    channel: 'sms',
    recipientName: 'Mummy',
    recipientAddress: '+91 98250 12345',
    message: 'Reached home',
    scheduledFor: FIXED_NOW,
    createdAt: FIXED_NOW,
    status: 'pending',
  });
  assert.equal(sms.targetUrl, 'sms:+919825012345?body=Reached%20home');

  const email = buildScheduledLaunchAction({
    id: '3',
    channel: 'email',
    recipientName: 'Client',
    recipientAddress: 'client@example.com',
    subject: 'Invoice',
    message: 'Attached bill',
    scheduledFor: FIXED_NOW,
    createdAt: FIXED_NOW,
    status: 'pending',
  });
  assert.ok(email.targetUrl?.startsWith('mailto:client%40example.com?'));
  assert.ok(email.targetUrl?.includes('subject=Invoice'));

  const ig = buildScheduledLaunchAction({
    id: '4',
    channel: 'other',
    appName: 'Instagram',
    recipientName: 'Promo Post',
    recipientAddress: '',
    message: 'New haircut offer!',
    scheduledFor: FIXED_NOW,
    createdAt: FIXED_NOW,
    status: 'pending',
  });
  assert.equal(ig.targetUrl, 'https://www.instagram.com');
  assert.equal(ig.messageText, 'New haircut offer!');
});

test('date/time helpers, due checks, countdown, and storage sanitizer behave accurately', () => {
  const combined = combineLocalDateTime('2026-12-25', '09:30');
  assert.ok(combined !== null);
  assert.equal(getLocalDateInputValue(combined), '2026-12-25');
  assert.equal(getLocalTimeInputValue(combined), '09:30');
  assert.equal(combineLocalDateTime('bad', '09:30'), null);

  assert.equal(formatScheduledCountdown(FIXED_NOW - 1000, FIXED_NOW), 'Due Now');
  assert.equal(formatScheduledCountdown(FIXED_NOW + 15 * 60_000, FIXED_NOW), 'In 15m');
  assert.equal(formatScheduledCountdown(FIXED_NOW + 150 * 60_000, FIXED_NOW), 'In 2h 30m');

  const sanitized = sanitizeStoredScheduledMessages([
    null,
    { id: 'bad' },
    {
      id: 'ok1',
      channel: 'whatsapp',
      recipientName: 'Amit',
      recipientAddress: '9876543210',
      message: 'Call back',
      scheduledFor: FIXED_NOW,
      createdAt: FIXED_NOW,
      status: 'pending',
    },
  ]);
  assert.equal(sanitized.length, 1);
  assert.equal(isScheduledMessageDue(sanitized[0], FIXED_NOW), true);
  assert.equal(isScheduledMessageDue({ ...sanitized[0], status: 'sent' }, FIXED_NOW), false);
});
