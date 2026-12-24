import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSheetA1Range,
  buildSheetAiContext,
  columnIndexToLetter,
  extractSpreadsheetId,
  parseCsvRowInput,
  parseSheetActionFromReply,
  stripStreamingSheetAction,
} from './googleSheets.ts';
import type { ActiveGoogleSheet } from '../types/chat.ts';

test('extractSpreadsheetId parses full URLs, query ids, and raw ids', () => {
  assert.equal(
    extractSpreadsheetId('https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0'),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(
    extractSpreadsheetId('https://drive.google.com/open?id=1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(
    extractSpreadsheetId('  1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms  '),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(extractSpreadsheetId('not a sheet'), null);
});

test('columnIndexToLetter converts 0-based indexes accurately', () => {
  assert.equal(columnIndexToLetter(0), 'A');
  assert.equal(columnIndexToLetter(25), 'Z');
  assert.equal(columnIndexToLetter(26), 'AA');
  assert.equal(columnIndexToLetter(27), 'AB');
});

test('buildSheetA1Range safely quotes tab names and rejects invalid ranges', () => {
  assert.equal(buildSheetA1Range("Sales '26", 'B2:D5'), "'Sales ''26'!B2:D5");
  assert.equal(buildSheetA1Range('Orders', 'Orders!A1:C3'), "'Orders'!A1:C3");
  assert.throws(() => buildSheetA1Range('Sheet1', 'A1;DROP'));
});

test('buildSheetAiContext includes sheet metadata, tab list, and numbered rows', () => {
  const sheet: ActiveGoogleSheet = {
    spreadsheetId: '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms',
    title: 'Bridal Bookings',
    spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit',
    tabs: [
      { sheetId: 0, title: 'December', rowCount: 100, columnCount: 6 },
      { sheetId: 1, title: 'January', rowCount: 50, columnCount: 6 },
    ],
    activeTab: 'December',
    values: [
      ['Name', 'Amount', 'City'],
      ['Priya', '5000', 'Rajkot'],
    ],
    totalRowsLoaded: 2,
    fetchedAt: 1000,
  };

  const ctx = buildSheetAiContext(sheet);
  assert.match(ctx, /Bridal Bookings/);
  assert.match(ctx, /All Tabs: December \(100×6\), January \(50×6\)/);
  assert.match(ctx, /Row \| A \| B \| C/);
  assert.match(ctx, /2 \| Priya \| 5000 \| Rajkot/);
});

test('parseSheetActionFromReply extracts valid append_rows and strips fenced JSON', () => {
  const reply = [
    'Me Priya no navo entry add karva taiyaar karyu che. Niche Confirm dabavo.',
    '',
    '```sheet-action',
    JSON.stringify({
      operation: 'append_rows',
      tabName: 'December',
      values: [['Neha', '7500', 'Surat']],
      summary: 'Add Neha booking (7500, Surat)',
    }),
    '```',
  ].join('\n');

  const result = parseSheetActionFromReply(
    reply,
    {
      spreadsheetId: '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms',
      title: 'Bridal Bookings',
      tabName: 'December',
    },
    () => 'act-1'
  );

  assert.equal(result.cleanReply, 'Me Priya no navo entry add karva taiyaar karyu che. Niche Confirm dabavo.');
  assert.ok(result.proposal);
  assert.equal(result.proposal.id, 'act-1');
  assert.equal(result.proposal.operation, 'append_rows');
  assert.deepEqual(result.proposal.values, [['Neha', '7500', 'Surat']]);
});

test('parseSheetActionFromReply rejects invalid update_range and handles streaming strip', () => {
  const badReply = 'Text\n```sheet-action\n{"operation":"update_range","range":"INVALID!@#","values":[["x"]]}\n```';
  const parsed = parseSheetActionFromReply(badReply, {
    spreadsheetId: '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms',
    title: 'Demo',
    tabName: 'Tab1',
  });
  assert.equal(parsed.proposal, undefined);
  assert.equal(parsed.cleanReply, 'Text');

  assert.equal(
    stripStreamingSheetAction('Hello user\n```sheet-action\n{"operation":"app'),
    'Hello user'
  );
});

test('parseCsvRowInput supports quoted commas and trims cells', () => {
  assert.deepEqual(
    parseCsvRowInput('Priya, "Rajkot, Gujarat", 5000'),
    ['Priya', 'Rajkot, Gujarat', '5000']
  );
});
