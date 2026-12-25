import type { CreatedFileAttachment } from '../types/chat.ts';
import {
  LOCAL_WORKBOOK_PREFIX,
  type LocalWorkbook,
} from './excelWorkbook.ts';

export interface CreatedFileSpec {
  fileName: string;
  sheetName: string;
  headers: string[];
  rows: string[][];
  summary: string;
}

export interface ParsedCreateFileReply {
  cleanReply: string;
  spec?: CreatedFileSpec;
}

export const SAVED_WORKBOOKS_KEY = 'mr_solanki_saved_workbooks_v1';
export const ACTIVE_WORKBOOK_ID_KEY = 'mr_solanki_active_workbook_id_v1';
export const MAX_SAVED_WORKBOOKS = 15;
const MAX_ROWS_PER_FILE = 500;
const MAX_COLS_PER_FILE = 40;

function sanitizeFileName(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
    .replace(/\s+/g, '-')
    .slice(0, 64);
  const base = cleaned || 'mr-solanki-sheet.xlsx';
  const lower = base.toLowerCase();
  if (lower.endsWith('.xlsx') || lower.endsWith('.csv')) {
    return base;
  }
  return `${base}.xlsx`;
}

function sanitizeSheetName(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[:\\/?*[\]]/g, '')
    .slice(0, 31);
  return cleaned || 'Sheet1';
}

/**
 * Masks any in-progress or completed ```create-file fenced block during streaming
 * so users never see raw JSON flickering in the chat bubble.
 */
export function stripStreamingCreateFile(rawText: string): string {
  const fenceStart = rawText.indexOf('```create-file');
  if (fenceStart === -1) return rawText;
  const afterStart = rawText.slice(fenceStart + '```create-file'.length);
  const closingIdx = afterStart.indexOf('```');
  const before = rawText.slice(0, fenceStart).trimEnd();
  if (closingIdx === -1) return before;
  const after = afterStart.slice(closingIdx + 3).trimStart();
  return [before, after].filter(Boolean).join('\n\n');
}

/**
 * Extracts and validates a ```create-file JSON block emitted by the AI reply.
 */
export function parseCreateFileFromReply(rawReply: string): ParsedCreateFileReply {
  const match = rawReply.match(/```create-file\s*([\s\S]*?)```/i);
  if (!match) {
    return { cleanReply: rawReply };
  }

  const cleanReply = rawReply
    .replace(/```create-file\s*[\s\S]*?```/i, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  try {
    const parsed = JSON.parse(match[1].trim()) as {
      fileName?: unknown;
      sheetName?: unknown;
      headers?: unknown;
      rows?: unknown;
      summary?: unknown;
    };

    const headers = Array.isArray(parsed.headers)
      ? parsed.headers
          .map((h) => String(h ?? '').trim())
          .filter(Boolean)
          .slice(0, MAX_COLS_PER_FILE)
      : [];

    const rows = Array.isArray(parsed.rows)
      ? parsed.rows
          .filter((r): r is unknown[] => Array.isArray(r))
          .slice(0, MAX_ROWS_PER_FILE)
          .map((r) => r.slice(0, MAX_COLS_PER_FILE).map((cell) => String(cell ?? '')))
      : [];

    if (headers.length === 0 && rows.length === 0) {
      return { cleanReply };
    }

    const fileName = sanitizeFileName(
      typeof parsed.fileName === 'string' ? parsed.fileName : 'mr-solanki-sheet.xlsx'
    );
    const sheetName = sanitizeSheetName(
      typeof parsed.sheetName === 'string' ? parsed.sheetName : 'Sheet1'
    );
    const summary =
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim().slice(0, 140)
        : `Created ${fileName} with ${rows.length} row(s)`;

    return {
      cleanReply,
      spec: {
        fileName,
        sheetName,
        headers,
        rows,
        summary,
      },
    };
  } catch {
    return { cleanReply };
  }
}

/**
 * Converts a validated CreatedFileSpec into a real LocalWorkbook ready to save, edit, and export.
 */
export function buildWorkbookFromSpec(
  spec: CreatedFileSpec,
  makeId: () => string = () =>
    `${LOCAL_WORKBOOK_PREFIX}${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
): { workbook: LocalWorkbook; attachment: CreatedFileAttachment } {
  const allRows: string[][] = [];
  if (spec.headers.length > 0) {
    allRows.push(spec.headers);
  }
  for (const row of spec.rows) {
    allRows.push(row);
  }

  const colCount = Math.max(
    spec.headers.length,
    ...allRows.map((r) => r.length),
    0
  );

  const workbook: LocalWorkbook = {
    id: makeId(),
    fileName: spec.fileName,
    sheets: [
      {
        name: spec.sheetName,
        rows: allRows,
      },
    ],
    activeTab: spec.sheetName,
    modifiedCount: 0,
    loadedAt: Date.now(),
  };

  const attachment: CreatedFileAttachment = {
    workbookId: workbook.id,
    fileName: workbook.fileName,
    sheetName: spec.sheetName,
    rowCount: spec.rows.length,
    colCount,
    summary: spec.summary,
    previewRows: allRows.slice(0, 5),
    savedLocal: true,
  };

  return { workbook, attachment };
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Exports the active tab of a LocalWorkbook as RFC-4180 CSV text (with UTF-8 BOM for Excel Gujarati/Hindi compatibility).
 */
export function exportWorkbookToCsvText(workbook: LocalWorkbook): string {
  const sheet =
    workbook.sheets.find((s) => s.name === workbook.activeTab) ?? workbook.sheets[0];
  if (!sheet) return '\uFEFF';
  const lines = sheet.rows.map((row) =>
    row.map((cell) => escapeCsvCell(String(cell ?? ''))).join(',')
  );
  return `\uFEFF${lines.join('\r\n')}`;
}

export function loadSavedWorkbooks(): LocalWorkbook[] {
  try {
    const raw = localStorage.getItem(SAVED_WORKBOOKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (w): w is LocalWorkbook =>
          Boolean(w) &&
          typeof w === 'object' &&
          typeof (w as LocalWorkbook).id === 'string' &&
          typeof (w as LocalWorkbook).fileName === 'string' &&
          Array.isArray((w as LocalWorkbook).sheets)
      )
      .slice(0, MAX_SAVED_WORKBOOKS);
  } catch {
    return [];
  }
}

export function saveWorkbooksList(list: LocalWorkbook[]): void {
  try {
    localStorage.setItem(
      SAVED_WORKBOOKS_KEY,
      JSON.stringify(list.slice(0, MAX_SAVED_WORKBOOKS))
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function upsertSavedWorkbook(
  existing: LocalWorkbook[],
  workbook: LocalWorkbook
): LocalWorkbook[] {
  const filtered = existing.filter((w) => w.id !== workbook.id);
  return [workbook, ...filtered].slice(0, MAX_SAVED_WORKBOOKS);
}

export function loadActiveWorkbookId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_WORKBOOK_ID_KEY);
  } catch {
    return null;
  }
}

export function saveActiveWorkbookId(id: string | null): void {
  try {
    if (id) {
      localStorage.setItem(ACTIVE_WORKBOOK_ID_KEY, id);
    } else {
      localStorage.removeItem(ACTIVE_WORKBOOK_ID_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}
