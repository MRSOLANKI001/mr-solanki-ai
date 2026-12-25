import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWorkspaceAiContext,
  escapeDriveQuery,
  formatCalendarEventTime,
  formatDriveFileSize,
  parseGmailHeader,
  shouldFetchWorkspaceContext,
} from './googleWorkspace.ts';

test('parseGmailHeader matches header names case-insensitively', () => {
  const headers = [
    { name: 'From', value: 'Rahul <rahul@example.com>' },
    { name: 'subject', value: 'Invoice #42' },
  ];
  assert.equal(parseGmailHeader(headers, 'Subject'), 'Invoice #42');
  assert.equal(parseGmailHeader(headers, 'FROM'), 'Rahul <rahul@example.com>');
  assert.equal(parseGmailHeader(headers, 'Date'), '');
});

test('escapeDriveQuery escapes backslashes and single quotes', () => {
  assert.equal(escapeDriveQuery("Manoj's \\Sheet"), "Manoj\\'s \\\\Sheet");
});

test('formatDriveFileSize formats bytes, KB, and MB cleanly', () => {
  assert.equal(formatDriveFileSize(undefined), '');
  assert.equal(formatDriveFileSize(512), '512 B');
  assert.equal(formatDriveFileSize(2048), '2.0 KB');
  assert.equal(formatDriveFileSize(3 * 1024 * 1024), '3.0 MB');
});

test('formatCalendarEventTime handles all-day and timed events', () => {
  assert.equal(formatCalendarEventTime({ date: '2026-12-26' }), '2026-12-26 (All day)');
  assert.ok(formatCalendarEventTime({ dateTime: '2026-12-26T10:30:00Z' }).length > 0);
  assert.equal(formatCalendarEventTime(undefined), '');
});

test('shouldFetchWorkspaceContext detects Gmail, Drive, and Calendar intent in English/Gujarati/Hindi', () => {
  assert.deepEqual(shouldFetchWorkspaceContext('Check my latest Gmail inbox'), {
    gmail: true,
    drive: false,
    calendar: false,
  });
  assert.deepEqual(shouldFetchWorkspaceContext('Mera Google Drive files dikhao'), {
    gmail: false,
    drive: true,
    calendar: false,
  });
  assert.deepEqual(shouldFetchWorkspaceContext('Aaj ni meeting ane schedule batavo'), {
    gmail: false,
    drive: false,
    calendar: true,
  });
});

test('buildWorkspaceAiContext builds readable bounded context and handles empty arrays', () => {
  const text = buildWorkspaceAiContext({
    emails: [
      {
        id: '1',
        subject: 'Order update',
        from: 'Shop',
        date: 'Fri',
        snippet: 'Delivered today',
        url: 'https://mail.google.com',
      },
    ],
    driveFiles: [],
    calendarEvents: [
      {
        id: 'ev1',
        summary: 'Team Call',
        startText: 'Dec 26, 10:00 AM',
        location: 'Meet',
        htmlLink: 'https://calendar.google.com',
      },
    ],
  });
  assert.ok(text.includes('GMAIL (Recent messages):'));
  assert.ok(text.includes('Order update'));
  assert.ok(text.includes('No matching files found.'));
  assert.ok(text.includes('Team Call'));
});
