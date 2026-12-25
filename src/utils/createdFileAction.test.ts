import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWorkbookFromSpec,
  exportWorkbookToCsvText,
  parseCreateFileFromReply,
  stripStreamingCreateFile,
  upsertSavedWorkbook,
} from './createdFileAction.ts';

test('parseCreateFileFromReply extracts valid sheet spec and strips fenced block', () => {
  const reply = [
    'Tamaru expense sheet banavi ne save kari didhu che!',
    '```create-file',
    JSON.stringify({
      fileName: 'Dec Expense Report',
      sheetName: 'Expenses:2026',
      headers: ['Date', 'Item', 'Amount'],
      rows: [
        ['2026-12-25', 'Milk', '60'],
        ['2026-12-25', 'Petrol', '500'],
      ],
      summary: '2 expense rows ready',
    }),
    '```',
  ].join('\n');

  const parsed = parseCreateFileFromReply(reply);
  assert.equal(parsed.cleanReply, 'Tamaru expense sheet banavi ne save kari didhu che!');
  assert.ok(parsed.spec);
  assert.equal(parsed.spec.fileName, 'Dec-Expense-Report.xlsx');
  assert.equal(parsed.spec.sheetName, 'Expenses2026');
  assert.equal(parsed.spec.headers.length, 3);
  assert.equal(parsed.spec.rows.length, 2);

  const { workbook, attachment } = buildWorkbookFromSpec(parsed.spec, () => 'local-excel:test-1');
  assert.equal(workbook.id, 'local-excel:test-1');
  assert.equal(workbook.sheets[0].rows.length, 3);
  assert.equal(attachment.rowCount, 2);
  assert.equal(attachment.colCount, 3);
  assert.equal(attachment.savedLocal, true);
});

test('stripStreamingCreateFile hides incomplete JSON during streaming', () => {
  assert.equal(
    stripStreamingCreateFile('Creating your sheet now.\n```create-file\n{"fileName":"sales'),
    'Creating your sheet now.'
  );
  assert.equal(stripStreamingCreateFile('Normal chat reply'), 'Normal chat reply');
});

test('exportWorkbookToCsvText produces UTF-8 BOM RFC-4180 CSV with Gujarati/commas escaped', () => {
  const { workbook } = buildWorkbookFromSpec(
    {
      fileName: 'test.xlsx',
      sheetName: 'Sheet1',
      headers: ['Name', 'Note', 'Amount'],
      rows: [['રાજ', 'Tea, snacks', '150']],
      summary: 'test',
    },
    () => 'local-excel:csv'
  );
  const csv = exportWorkbookToCsvText(workbook);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('Name,Note,Amount'));
  assert.ok(csv.includes('રાજ,"Tea, snacks",150'));
});

test('upsertSavedWorkbook places newest workbook first and deduplicates by id', () => {
  const w1 = buildWorkbookFromSpec(
    { fileName: 'a.xlsx', sheetName: 'S1', headers: ['A'], rows: [['1']], summary: 's' },
    () => 'local-excel:1'
  ).workbook;
  const w2 = buildWorkbookFromSpec(
    { fileName: 'b.xlsx', sheetName: 'S1', headers: ['B'], rows: [['2']], summary: 's' },
    () => 'local-excel:2'
  ).workbook;
  const w1Updated = { ...w1, fileName: 'a-updated.xlsx' };

  const list = upsertSavedWorkbook(upsertSavedWorkbook([w1], w2), w1Updated);
  assert.equal(list.length, 2);
  assert.equal(list[0].id, 'local-excel:1');
  assert.equal(list[0].fileName, 'a-updated.xlsx');
  assert.equal(list[1].id, 'local-excel:2');
});
