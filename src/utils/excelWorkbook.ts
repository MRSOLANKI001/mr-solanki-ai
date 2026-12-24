import * as XLSX from 'xlsx';
import type { PendingSheetAction } from '../types/chat.ts';

export const LOCAL_WORKBOOK_PREFIX = 'local-excel:';
export const MAX_WORKBOOK_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_WORKBOOK_SHEETS = 25;
export const MAX_CONTEXT_ROWS = 200;
export const MAX_CONTEXT_COLS = 30;
export const MAX_CONTEXT_CHARS = 15000;

export interface LocalWorkbookSheet {
  name: string;
  rows: string[][];
}

export interface LocalWorkbook {
  id: string;
  fileName: string;
  sheets: LocalWorkbookSheet[];
  activeTab: string;
  modifiedCount: number;
  loadedAt: number;
}

export interface A1RangeBounds {
  startRow: number; // 0-indexed inclusive
  endRow: number; // 0-indexed inclusive
  startCol: number; // 0-indexed inclusive
  endCol: number; // 0-indexed inclusive
}

const MAX_EDIT_ROW = 10_000;
const MAX_EDIT_COL = 200;

export function isLocalWorkbookId(id: string | undefined | null): boolean {
  return Boolean(id && id.startsWith(LOCAL_WORKBOOK_PREFIX));
}

export function columnIndexToLetter(colIndex: number): string {
  let n = colIndex + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result || 'A';
}

export function columnLetterToIndex(letters: string): number {
  const clean = letters.trim().toUpperCase();
  let index = 0;
  for (let i = 0; i < clean.length; i += 1) {
    const code = clean.charCodeAt(i);
    if (code < 65 || code > 90) return -1;
    index = index * 26 + (code - 64);
  }
  return index - 1;
}

/**
 * Safely parses an A1 cell or rectangular range (e.g. "B2" or "A2:C5") into 0-indexed bounds.
 */
export function parseA1RangeBounds(rawRange: string): A1RangeBounds | null {
  const cleaned = rawRange.trim().toUpperCase();
  const afterBang = cleaned.includes('!') ? cleaned.split('!').pop()?.trim() ?? '' : cleaned;
  const match = afterBang.match(/^([A-Z]{1,3})(\d{1,7})(?::([A-Z]{1,3})(\d{1,7}))?$/);
  if (!match) return null;

  const c1 = columnLetterToIndex(match[1]);
  const r1 = Number(match[2]) - 1;
  const c2 = match[3] ? columnLetterToIndex(match[3]) : c1;
  const r2 = match[4] ? Number(match[4]) - 1 : r1;

  if (
    c1 < 0 ||
    c2 < 0 ||
    r1 < 0 ||
    r2 < 0 ||
    !Number.isFinite(r1) ||
    !Number.isFinite(r2)
  ) {
    return null;
  }

  const startRow = Math.min(r1, r2);
  const endRow = Math.max(r1, r2);
  const startCol = Math.min(c1, c2);
  const endCol = Math.max(c1, c2);

  if (endRow >= MAX_EDIT_ROW || endCol >= MAX_EDIT_COL) {
    return null;
  }

  return { startRow, endRow, startCol, endCol };
}

function normalizeMatrix(rawRows: unknown[][]): string[][] {
  return rawRows.map((row) =>
    Array.isArray(row)
      ? row.map((cell) => (cell === null || cell === undefined ? '' : String(cell)))
      : []
  );
}

/**
 * Parses an uploaded .xlsx, .xls, or .csv byte buffer into a LocalWorkbook.
 */
export function parseWorkbookFromBytes(
  input: ArrayBuffer | Uint8Array,
  fileName: string,
  makeId: () => string = () => `${LOCAL_WORKBOOK_PREFIX}${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
): LocalWorkbook {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.byteLength === 0) {
    throw new Error('Selected file is empty.');
  }
  if (bytes.byteLength > MAX_WORKBOOK_BYTES) {
    throw new Error('File is too large. Maximum supported size is 10 MB.');
  }

  const cleanName = fileName.trim() || 'workbook.xlsx';
  const isCsv = cleanName.toLowerCase().endsWith('.csv');

  let wb: XLSX.WorkBook;
  if (isCsv) {
    const csvText = new TextDecoder('utf-8').decode(bytes);
    wb = XLSX.read(csvText, { type: 'string' });
  } else {
    wb = XLSX.read(bytes, { type: 'array' });
  }

  const sheetNames = wb.SheetNames.slice(0, MAX_WORKBOOK_SHEETS);
  if (sheetNames.length === 0) {
    throw new Error('No sheets found in this file.');
  }

  const sheets: LocalWorkbookSheet[] = sheetNames.map((name) => {
    const ws = wb.Sheets[name];
    const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
      blankrows: false,
      raw: false,
    });
    return {
      name,
      rows: normalizeMatrix(aoa),
    };
  });

  return {
    id: makeId(),
    fileName: cleanName,
    sheets,
    activeTab: sheets[0].name,
    modifiedCount: 0,
    loadedAt: Date.now(),
  };
}

/**
 * Creates a clean starter workbook so any user can build and export Excel sheets right away.
 */
export function createBlankWorkbook(
  fileName = 'my-sheet.xlsx',
  headers: readonly string[] = ['Item', 'Category', 'Amount', 'Date', 'Note'],
  makeId: () => string = () => `${LOCAL_WORKBOOK_PREFIX}${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
): LocalWorkbook {
  const cleanName = fileName.trim() || 'my-sheet.xlsx';
  return {
    id: makeId(),
    fileName: cleanName.toLowerCase().endsWith('.xlsx') || cleanName.toLowerCase().endsWith('.csv')
      ? cleanName
      : `${cleanName}.xlsx`,
    sheets: [
      {
        name: 'Sheet1',
        rows: [Array.from(headers)],
      },
    ],
    activeTab: 'Sheet1',
    modifiedCount: 0,
    loadedAt: Date.now(),
  };
}

/**
 * Immutably applies append_rows, update_range, or clear_range to the matching sheet tab.
 */
export function applyWorkbookAction(
  workbook: LocalWorkbook,
  action: PendingSheetAction
): LocalWorkbook {
  const targetIdx = workbook.sheets.findIndex(
    (s) => s.name.toLowerCase() === action.tabName.toLowerCase()
  );
  const resolvedIdx = targetIdx >= 0 ? targetIdx : workbook.sheets.findIndex((s) => s.name === workbook.activeTab);
  if (resolvedIdx < 0) {
    throw new Error(`Sheet tab "${action.tabName}" was not found.`);
  }

  const targetSheet = workbook.sheets[resolvedIdx];
  const nextRows = targetSheet.rows.map((r) => [...r]);

  if (action.operation === 'append_rows') {
    const rowsToAdd = action.values ?? [];
    if (rowsToAdd.length === 0) {
      throw new Error('No rows provided to append.');
    }
    for (const row of rowsToAdd) {
      nextRows.push(row.map((cell) => String(cell ?? '')));
    }
  } else if (action.operation === 'update_range') {
    if (!action.range || !action.values || action.values.length === 0) {
      throw new Error('Missing target range or values for update.');
    }
    const bounds = parseA1RangeBounds(action.range);
    if (!bounds) {
      throw new Error(`Invalid cell range "${action.range}".`);
    }
    for (let rOffset = 0; rOffset < action.values.length; rOffset += 1) {
      const rIdx = bounds.startRow + rOffset;
      if (rIdx >= MAX_EDIT_ROW) break;
      while (nextRows.length <= rIdx) {
        nextRows.push([]);
      }
      const incomingRow = action.values[rOffset];
      for (let cOffset = 0; cOffset < incomingRow.length; cOffset += 1) {
        const cIdx = bounds.startCol + cOffset;
        if (cIdx >= MAX_EDIT_COL) break;
        while (nextRows[rIdx].length <= cIdx) {
          nextRows[rIdx].push('');
        }
        nextRows[rIdx][cIdx] = String(incomingRow[cOffset] ?? '');
      }
    }
  } else if (action.operation === 'clear_range') {
    if (!action.range) {
      throw new Error('Missing target range to clear.');
    }
    const bounds = parseA1RangeBounds(action.range);
    if (!bounds) {
      throw new Error(`Invalid cell range "${action.range}".`);
    }
    for (let rIdx = bounds.startRow; rIdx <= bounds.endRow && rIdx < nextRows.length; rIdx += 1) {
      for (let cIdx = bounds.startCol; cIdx <= bounds.endCol && cIdx < nextRows[rIdx].length; cIdx += 1) {
        nextRows[rIdx][cIdx] = '';
      }
    }
  } else {
    throw new Error('Unsupported spreadsheet operation.');
  }

  const nextSheets = workbook.sheets.map((s, idx) =>
    idx === resolvedIdx ? { ...s, rows: nextRows } : s
  );

  return {
    ...workbook,
    sheets: nextSheets,
    activeTab: targetSheet.name,
    modifiedCount: workbook.modifiedCount + 1,
  };
}

/**
 * Returns rows filtered by a case-insensitive substring query (preserving original 1-indexed row number).
 */
export function filterWorkbookRows(
  rows: readonly (readonly string[])[],
  query: string
): Array<{ rowNumber: number; cells: readonly string[] }> {
  const cleaned = query.trim().toLowerCase();
  const mapped = rows.map((cells, idx) => ({ rowNumber: idx + 1, cells }));
  if (!cleaned) return mapped;
  return mapped.filter((entry, idx) => {
    if (idx === 0) return true; // Always keep header row visible
    return entry.cells.some((cell) => cell.toLowerCase().includes(cleaned));
  });
}

/**
 * Builds a bounded plain-text spreadsheet context for Gemini chat (matching sheetContext contract).
 */
export function buildWorkbookAiContext(workbook: LocalWorkbook): string {
  const activeSheet =
    workbook.sheets.find((s) => s.name === workbook.activeTab) ?? workbook.sheets[0];
  if (!activeSheet) return '';

  const totalRows = activeSheet.rows.length;
  const maxCols = Math.min(
    MAX_CONTEXT_COLS,
    activeSheet.rows.reduce((acc, r) => Math.max(acc, r.length), 0)
  );
  const tabList = workbook.sheets.map((s) => `${s.name} (${s.rows.length} rows)`).join(', ');
  const headerLetters = Array.from({ length: Math.max(1, maxCols) }, (_, idx) =>
    columnIndexToLetter(idx)
  );

  const lines: string[] = [
    `Source: Local Excel/CSV File (NOT Google Sheets — edits apply locally and user downloads updated file)`,
    `File Name: ${workbook.fileName}`,
    `Available Tabs: ${tabList}`,
    `Active Tab: ${activeSheet.name}`,
    `Total Rows Loaded: ${totalRows}`,
    `Columns: ${headerLetters.join(', ')}`,
    'Rows (1-indexed):',
  ];

  const rowSlice = activeSheet.rows.slice(0, MAX_CONTEXT_ROWS);
  let usedChars = lines.join('\n').length;

  for (let i = 0; i < rowSlice.length; i += 1) {
    const row = rowSlice[i]
      .slice(0, MAX_CONTEXT_COLS)
      .map((cell) => String(cell ?? '').replace(/\s+/g, ' ').trim().slice(0, 120));
    const line = `Row ${i + 1}: ${row.join(' | ')}`;
    if (usedChars + line.length + 1 > MAX_CONTEXT_CHARS) {
      lines.push(`... (truncated at row ${i} to stay within context budget)`);
      break;
    }
    lines.push(line);
    usedChars += line.length + 1;
  }

  return lines.join('\n');
}

/**
 * Serializes a LocalWorkbook back to standard .xlsx binary bytes.
 */
export function exportWorkbookToXlsxBytes(workbook: LocalWorkbook): Uint8Array {
  const wb = XLSX.utils.book_new();
  for (const sheet of workbook.sheets) {
    const safeName = sheet.name.replace(/[:\\/?*[\]]/g, ' ').trim().slice(0, 31) || 'Sheet1';
    const ws = XLSX.utils.aoa_to_sheet(sheet.rows);
    XLSX.utils.book_append_sheet(wb, ws, safeName);
  }
  const output = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer | Uint8Array;
  return output instanceof Uint8Array ? output : new Uint8Array(output);
}

/**
 * Serializes a single sheet to standard RFC 4180 CSV text.
 */
export function exportSheetToCsv(sheet: LocalWorkbookSheet): string {
  return sheet.rows
    .map((row) =>
      row
        .map((cell) => {
          const text = String(cell ?? '');
          if (/[",\r\n]/.test(text)) {
            return `"${text.replace(/"/g, '""')}"`;
          }
          return text;
        })
        .join(',')
    )
    .join('\r\n');
}

export function getDownloadBaseName(fileName: string): string {
  const stripped = fileName.replace(/\.(xlsx|xls|csv)$/i, '').trim();
  return stripped || 'workbook';
}

export function triggerWorkbookFileDownload(
  data: Uint8Array | string,
  fileName: string,
  mimeType: string
): void {
  if (typeof document === 'undefined') return;
  const blobPart: BlobPart =
    typeof data === 'string'
      ? data
      : new Uint8Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer);
  const blob = new Blob([blobPart], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
