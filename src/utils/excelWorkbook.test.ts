import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyWorkbookAction,
  buildWorkbookAiContext,
  columnIndexToLetter,
  columnLetterToIndex,
  createBlankWorkbook,
  exportSheetToCsv,
  exportWorkbookToXlsxBytes,
  filterWorkbookRows,
  getDownloadBaseName,
  isLocalWorkbookId,
  parseA1RangeBounds,
  parseWorkbookFromBytes,
} from './excelWorkbook';

test('column letter conversion and A1 range bounds parsing work accurately', () => {
  assert.equal(columnIndexToLetter(0), 'A');
  assert.equal(columnIndexToLetter(25), 'Z');
  assert.equal(columnIndexToLetter(26), 'AA');
  assert.equal(columnLetterToIndex('A'), 0);
  assert.equal(columnLetterToIndex('AA'), 26);

  assert.deepEqual(parseA1RangeBounds('B2'), {
    startRow: 1,
    endRow: 1,
    startCol: 1,
    endCol: 1,
  });
  assert.deepEqual(parseA1RangeBounds('Sheet1!a2:c5'), {
    startRow: 1,
    endRow: 4,
    startCol: 0,
    endCol: 2,
  });
  assert.equal(parseA1RangeBounds('bad range'), null);
});

test('parses CSV bytes and supports append, update, clear mutations immutably', () => {
  const csv = 'Item,Qty,Price\nTea,2,20\nCoffee,1,50\n';
  const bytes = new TextEncoder().encode(csv);
  const wb = parseWorkbookFromBytes(bytes, 'sales.csv', () => 'local-excel:test1');

  assert.equal(isLocalWorkbookId(wb.id), true);
  assert.equal(isLocalWorkbookId('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'), false);
  assert.equal(wb.sheets.length, 1);
  assert.equal(wb.sheets[0].rows.length, 3);
  assert.deepEqual(wb.sheets[0].rows[0], ['Item', 'Qty', 'Price']);

  const appended = applyWorkbookAction(wb, {
    id: 'a1',
    operation: 'append_rows',
    spreadsheetId: wb.id,
    spreadsheetTitle: wb.fileName,
    tabName: wb.activeTab,
    values: [['Samosa', '4', '80']],
    summary: 'Add Samosa',
  });
  assert.equal(wb.sheets[0].rows.length, 3); // original untouched
  assert.equal(appended.sheets[0].rows.length, 4);
  assert.equal(appended.modifiedCount, 1);
  assert.deepEqual(appended.sheets[0].rows[3], ['Samosa', '4', '80']);

  const updated = applyWorkbookAction(appended, {
    id: 'a2',
    operation: 'update_range',
    spreadsheetId: wb.id,
    spreadsheetTitle: wb.fileName,
    tabName: wb.activeTab,
    range: 'C2',
    values: [['25']],
    summary: 'Update Tea price',
  });
  assert.equal(updated.sheets[0].rows[1][2], '25');
  assert.equal(updated.modifiedCount, 2);

  const cleared = applyWorkbookAction(updated, {
    id: 'a3',
    operation: 'clear_range',
    spreadsheetId: wb.id,
    spreadsheetTitle: wb.fileName,
    tabName: wb.activeTab,
    range: 'B3:C3',
    summary: 'Clear Coffee qty & price',
  });
  assert.equal(cleared.sheets[0].rows[2][1], '');
  assert.equal(cleared.sheets[0].rows[2][2], '');
});

test('round-trips multi-sheet Excel .xlsx bytes and builds bounded AI context', () => {
  const starter = createBlankWorkbook('accounts', ['Name', 'Amount'], () => 'local-excel:test2');
  const wb = {
    ...starter,
    sheets: [
      {
        name: 'Income',
        rows: [
          ['Name', 'Amount'],
          ['Shop Sale', '5000'],
          ['Online', '3200'],
        ],
      },
      {
        name: 'Expense',
        rows: [
          ['Item', 'Cost'],
          ['Rent, Main', '1500'],
        ],
      },
    ],
    activeTab: 'Income',
  };

  const xlsxBytes = exportWorkbookToXlsxBytes(wb);
  const reloaded = parseWorkbookFromBytes(xlsxBytes, 'accounts.xlsx', () => 'local-excel:reloaded');
  assert.equal(reloaded.sheets.length, 2);
  assert.deepEqual(
    reloaded.sheets.map((s) => s.name),
    ['Income', 'Expense']
  );
  assert.deepEqual(reloaded.sheets[0].rows[1], ['Shop Sale', '5000']);
  assert.deepEqual(reloaded.sheets[1].rows[1], ['Rent, Main', '1500']);

  const csvOut = exportSheetToCsv(reloaded.sheets[1]);
  assert.equal(csvOut, 'Item,Cost\r\n"Rent, Main",1500');
  assert.equal(getDownloadBaseName('accounts.xlsx'), 'accounts');

  const context = buildWorkbookAiContext(reloaded);
  assert.ok(context.includes('Local Excel/CSV File'));
  assert.ok(context.includes('accounts.xlsx'));
  assert.ok(context.includes('Shop Sale | 5000'));

  const filtered = filterWorkbookRows(reloaded.sheets[0].rows, 'online');
  assert.equal(filtered.length, 2); // header + Online row
  assert.equal(filtered[1].rowNumber, 3);
});
