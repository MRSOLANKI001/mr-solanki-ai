import type {
  ActiveGoogleSheet,
  DriveSpreadsheetSummary,
  PendingSheetAction,
  SheetActionOperation,
  SheetTabMeta,
} from '../types/chat';

export class SheetsApiAuthError extends Error {
  constructor(message = 'Your Google Sheets access expired. Please sign in again.') {
    super(message);
    this.name = 'SheetsApiAuthError';
  }
}

const SHEET_ID_RE = /^[a-zA-Z0-9-_]{15,80}$/;
const SAFE_A1_RANGE_RE = /^[A-Za-z]{1,3}\d{1,7}(?::[A-Za-z]{1,3}\d{1,7})?$/;
const MAX_CONTEXT_ROWS = 120;
const MAX_CONTEXT_COLS = 20;
const MAX_CONTEXT_CHARS = 15000;

/**
 * Extracts a Google Sheets spreadsheetId from a full URL or raw ID.
 */
export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]{15,80})/);
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }

  const queryMatch = trimmed.match(/[?&]id=([a-zA-Z0-9-_]{15,80})/);
  if (queryMatch?.[1]) {
    return queryMatch[1];
  }

  if (SHEET_ID_RE.test(trimmed)) {
    return trimmed;
  }

  return null;
}

/**
 * Converts a 0-based column index into an A1 column letter (0 -> A, 25 -> Z, 26 -> AA).
 */
export function columnIndexToLetter(index: number): string {
  let n = Math.max(0, Math.floor(index));
  let result = '';
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

/**
 * Escapes and wraps a sheet tab name safely for A1 range notation.
 */
export function quoteSheetTabName(tabName: string): string {
  const escaped = tabName.replace(/'/g, "''");
  return `'${escaped}'`;
}

/**
 * Builds a safe A1 range string combining tab name and optional cell range.
 * Rejects invalid range characters to prevent malformed API requests.
 */
export function buildSheetA1Range(tabName: string, cellRange?: string): string {
  const quotedTab = quoteSheetTabName(tabName);
  const cleaned = (cellRange ?? '').trim().toUpperCase().replace(/\$/g, '');
  if (!cleaned) {
    return `${quotedTab}!A1:${columnIndexToLetter(MAX_CONTEXT_COLS - 1)}${MAX_CONTEXT_ROWS}`;
  }
  // Strip duplicate tab prefix if the model or user included it
  const afterBang = cleaned.includes('!') ? cleaned.split('!').pop()?.trim() ?? '' : cleaned;
  if (!SAFE_A1_RANGE_RE.test(afterBang)) {
    throw new Error(`Invalid cell range "${cellRange}". Use format like A1 or B2:D5.`);
  }
  return `${quotedTab}!${afterBang}`;
}

/**
 * Formats an active Google Sheet into a compact, bounded context block for Gemini.
 */
export function buildSheetAiContext(sheet: ActiveGoogleSheet): string {
  const tabsList = sheet.tabs.map((t) => `${t.title} (${t.rowCount}×${t.columnCount})`).join(', ');
  const rows = sheet.values.slice(0, MAX_CONTEXT_ROWS);
  const maxCols = Math.min(
    MAX_CONTEXT_COLS,
    rows.reduce((max, r) => Math.max(max, r.length), 0) || 1
  );

  const lines: string[] = [
    `Spreadsheet Title: ${sheet.title}`,
    `Spreadsheet ID: ${sheet.spreadsheetId}`,
    `All Tabs: ${tabsList}`,
    `Active Tab: ${sheet.activeTab}`,
    `Loaded Rows: ${rows.length} (starting at row 1, columns A..${columnIndexToLetter(Math.max(0, maxCols - 1))})`,
    '',
  ];

  if (rows.length === 0) {
    lines.push('(This tab is currently empty.)');
  } else {
    const colHeader = ['Row', ...Array.from({ length: maxCols }, (_, i) => columnIndexToLetter(i))];
    lines.push(colHeader.join(' | '));
    for (let r = 0; r < rows.length; r++) {
      const cells = Array.from({ length: maxCols }, (_, c) =>
        String(rows[r]?.[c] ?? '').replace(/[\r\n]+/g, ' ').replace(/\|/g, '/').trim()
      );
      lines.push(`${r + 1} | ${cells.join(' | ')}`);
    }
  }

  return lines.join('\n').slice(0, MAX_CONTEXT_CHARS);
}

/**
 * Masks any in-progress or completed ```sheet-action fenced block during streaming
 * so raw JSON never flashes inside the chat bubble.
 */
export function stripStreamingSheetAction(rawText: string): string {
  const fenceStart = rawText.indexOf('```sheet-action');
  if (fenceStart === -1) return rawText;
  const afterStart = rawText.slice(fenceStart);
  const closeIdx = afterStart.indexOf('```', 15);
  if (closeIdx === -1) {
    return rawText.slice(0, fenceStart).trimEnd();
  }
  const before = rawText.slice(0, fenceStart).trimEnd();
  const after = afterStart.slice(closeIdx + 3).trimStart();
  return [before, after].filter(Boolean).join('\n\n');
}

function sanitizeValuesMatrix(raw: unknown): string[][] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 25)
    .filter((row): row is unknown[] => Array.isArray(row))
    .map((row) =>
      row
        .slice(0, MAX_CONTEXT_COLS)
        .map((cell) =>
          cell === null || cell === undefined ? '' : String(cell).slice(0, 500)
        )
    )
    .filter((row) => row.length > 0);
}

/**
 * Extracts and validates a ```sheet-action JSON proposal from the AI reply.
 */
export function parseSheetActionFromReply(
  rawReply: string,
  fallbackSheet: { spreadsheetId: string; title: string; tabName: string },
  makeId: () => string = () => `sheet-act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
): { cleanReply: string; proposal?: PendingSheetAction } {
  const match = rawReply.match(/```sheet-action\s*([\s\S]*?)```/i);
  if (!match) {
    return { cleanReply: rawReply };
  }

  const cleanReply = (
    rawReply.slice(0, match.index ?? 0).trimEnd() +
    '\n\n' +
    rawReply.slice((match.index ?? 0) + match[0].length).trimStart()
  ).trim();

  let parsed: Record<string, unknown>;
  try {
    const obj = JSON.parse(match[1].trim());
    if (!obj || typeof obj !== 'object') {
      return { cleanReply };
    }
    parsed = obj as Record<string, unknown>;
  } catch {
    return { cleanReply };
  }

  const operation = parsed.operation as SheetActionOperation;
  if (operation !== 'append_rows' && operation !== 'update_range' && operation !== 'clear_range') {
    return { cleanReply };
  }

  const tabName =
    typeof parsed.tabName === 'string' && parsed.tabName.trim()
      ? parsed.tabName.trim().slice(0, 100)
      : fallbackSheet.tabName;

  const summary =
    typeof parsed.summary === 'string' && parsed.summary.trim()
      ? parsed.summary.trim().slice(0, 180)
      : operation === 'append_rows'
        ? `Add row(s) to ${tabName}`
        : operation === 'update_range'
          ? `Update cells in ${tabName}`
          : `Clear cells in ${tabName}`;

  if (operation === 'append_rows') {
    const values = sanitizeValuesMatrix(parsed.values);
    if (values.length === 0) return { cleanReply };
    return {
      cleanReply,
      proposal: {
        id: makeId(),
        operation,
        spreadsheetId: fallbackSheet.spreadsheetId,
        spreadsheetTitle: fallbackSheet.title,
        tabName,
        values,
        summary,
      },
    };
  }

  const rawRange = typeof parsed.range === 'string' ? parsed.range.trim().toUpperCase() : '';
  const afterBang = rawRange.includes('!') ? rawRange.split('!').pop()?.trim() ?? '' : rawRange;
  if (!SAFE_A1_RANGE_RE.test(afterBang)) {
    return { cleanReply };
  }

  if (operation === 'clear_range') {
    return {
      cleanReply,
      proposal: {
        id: makeId(),
        operation,
        spreadsheetId: fallbackSheet.spreadsheetId,
        spreadsheetTitle: fallbackSheet.title,
        tabName,
        range: afterBang,
        summary,
      },
    };
  }

  const values = sanitizeValuesMatrix(parsed.values);
  if (values.length === 0) return { cleanReply };

  return {
    cleanReply,
    proposal: {
      id: makeId(),
      operation,
      spreadsheetId: fallbackSheet.spreadsheetId,
      spreadsheetTitle: fallbackSheet.title,
      tabName,
      range: afterBang,
      values,
      summary,
    },
  };
}

/**
 * Parses a comma-separated row input into cell strings, supporting quoted commas.
 */
export function parseCsvRowInput(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

async function handleSheetsFetch<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  });

  if (response.status === 401) {
    throw new SheetsApiAuthError();
  }

  if (!response.ok) {
    let message = 'Google Sheets request failed. Please try again.';
    try {
      const errBody = (await response.json()) as { error?: { message?: string } };
      if (errBody?.error?.message) {
        message = errBody.error.message;
      }
    } catch {
      // Keep default message
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export async function listRecentSpreadsheets(
  accessToken: string,
  pageSize = 20
): Promise<DriveSpreadsheetSummary[]> {
  const q = encodeURIComponent(
    "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false"
  );
  const fields = encodeURIComponent('files(id,name,modifiedTime)');
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime%20desc&pageSize=${pageSize}&fields=${fields}`;
  const data = await handleSheetsFetch<{ files?: DriveSpreadsheetSummary[] }>(url, accessToken);
  return Array.isArray(data.files) ? data.files : [];
}

export async function fetchSpreadsheetMeta(
  accessToken: string,
  spreadsheetId: string
): Promise<{
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  tabs: SheetTabMeta[];
}> {
  const fields = encodeURIComponent(
    'spreadsheetId,spreadsheetUrl,properties.title,sheets(properties(sheetId,title,gridProperties(rowCount,columnCount)))'
  );
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}?fields=${fields}`;
  const data = await handleSheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: Array<{
      properties?: {
        sheetId?: number;
        title?: string;
        gridProperties?: { rowCount?: number; columnCount?: number };
      };
    }>;
  }>(url, accessToken);

  const tabs: SheetTabMeta[] = (data.sheets ?? []).map((s, idx) => ({
    sheetId: s.properties?.sheetId ?? idx,
    title: s.properties?.title || `Sheet${idx + 1}`,
    rowCount: s.properties?.gridProperties?.rowCount ?? 0,
    columnCount: s.properties?.gridProperties?.columnCount ?? 0,
  }));

  if (tabs.length === 0) {
    throw new Error('This spreadsheet has no accessible sheet tabs.');
  }

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'Untitled Spreadsheet',
    spreadsheetUrl:
      data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`,
    tabs,
  };
}

export async function fetchSheetValues(
  accessToken: string,
  spreadsheetId: string,
  tabName: string
): Promise<string[][]> {
  const range = encodeURIComponent(buildSheetA1Range(tabName));
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${range}?valueRenderOption=FORMATTED_VALUE`;
  const data = await handleSheetsFetch<{ values?: unknown[][] }>(url, accessToken);
  if (!Array.isArray(data.values)) return [];
  return data.values.map((row) =>
    Array.isArray(row) ? row.map((cell) => (cell === null || cell === undefined ? '' : String(cell))) : []
  );
}

export async function loadActiveGoogleSheet(
  accessToken: string,
  spreadsheetId: string,
  preferredTab?: string
): Promise<ActiveGoogleSheet> {
  const meta = await fetchSpreadsheetMeta(accessToken, spreadsheetId);
  const chosenTab =
    preferredTab && meta.tabs.some((t) => t.title === preferredTab)
      ? preferredTab
      : meta.tabs[0].title;
  const values = await fetchSheetValues(accessToken, spreadsheetId, chosenTab);
  return {
    ...meta,
    activeTab: chosenTab,
    values,
    totalRowsLoaded: values.length,
    fetchedAt: Date.now(),
  };
}

export async function createNewSpreadsheet(
  accessToken: string,
  title: string
): Promise<ActiveGoogleSheet> {
  const safeTitle = title.trim().slice(0, 100) || 'MR SOLANKI AI Sheet';
  const created = await handleSheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
  }>('https://sheets.googleapis.com/v4/spreadsheets', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title: safeTitle },
    }),
  });
  return loadActiveGoogleSheet(accessToken, created.spreadsheetId);
}

export async function appendSheetRows(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  rows: string[][]
): Promise<{ updatedRange?: string; updatedRows?: number }> {
  const range = encodeURIComponent(`${quoteSheetTabName(tabName)}!A1`);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;
  const data = await handleSheetsFetch<{
    updates?: { updatedRange?: string; updatedRows?: number };
  }>(url, accessToken, {
    method: 'POST',
    body: JSON.stringify({ values: rows }),
  });
  return data.updates ?? {};
}

export async function updateSheetRange(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  cellRange: string,
  values: string[][]
): Promise<{ updatedRange?: string; updatedCells?: number }> {
  const fullRange = encodeURIComponent(buildSheetA1Range(tabName, cellRange));
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${fullRange}?valueInputOption=USER_ENTERED`;
  const data = await handleSheetsFetch<{
    updatedRange?: string;
    updatedCells?: number;
  }>(url, accessToken, {
    method: 'PUT',
    body: JSON.stringify({ values }),
  });
  return data;
}

export async function clearSheetRange(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  cellRange: string
): Promise<{ clearedRange?: string }> {
  const fullRange = encodeURIComponent(buildSheetA1Range(tabName, cellRange));
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${fullRange}:clear`;
  return handleSheetsFetch<{ clearedRange?: string }>(url, accessToken, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

// --- Google Picker dynamic loader (per workspace-integration/references/picker.md) ---

declare global {
  interface Window {
    gapi?: {
      load: (name: string, options: { callback: () => void; onerror?: () => void }) => void;
    };
    google?: {
      picker?: {
        PickerBuilder: new () => {
          addView: (view: unknown) => unknown;
          setOAuthToken: (token: string) => unknown;
          setCallback: (cb: (data: { action: string; docs?: Array<{ id: string; name: string }> }) => void) => unknown;
          setOrigin: (origin: string) => unknown;
          build: () => { setVisible: (visible: boolean) => void };
        };
        DocsView: new (viewId: string) => {
          setIncludeFolders?: (include: boolean) => unknown;
          setMimeTypes?: (mimeTypes: string) => unknown;
        };
        ViewId: {
          SPREADSHEETS: string;
          DOCS: string;
        };
        Action: {
          PICKED: string;
          CANCEL: string;
        };
      };
    };
  }
}

let pickerLoadPromise: Promise<void> | null = null;

function ensurePickerLoaded(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Picker is only available in a browser.'));
  }
  if (window.google?.picker) {
    return Promise.resolve();
  }
  if (pickerLoadPromise) return pickerLoadPromise;

  pickerLoadPromise = new Promise<void>((resolve, reject) => {
    const loadPickerModule = () => {
      if (!window.gapi) {
        pickerLoadPromise = null;
        reject(new Error('Could not initialize Google Picker library.'));
        return;
      }
      window.gapi.load('picker', {
        callback: () => resolve(),
        onerror: () => {
          pickerLoadPromise = null;
          reject(new Error('Failed to load Google Picker.'));
        },
      });
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://apis.google.com/js/api.js"]'
    );
    if (existingScript && window.gapi) {
      loadPickerModule();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://apis.google.com/js/api.js';
    script.async = true;
    script.onload = loadPickerModule;
    script.onerror = () => {
      pickerLoadPromise = null;
      reject(new Error('Could not load Google Picker script.'));
    };
    document.head.appendChild(script);
  });

  return pickerLoadPromise;
}

/**
 * Opens the official Google Picker filtered to Google Spreadsheets (no developer key required).
 */
export async function openGoogleSheetPicker(
  accessToken: string
): Promise<{ id: string; name: string } | null> {
  await ensurePickerLoaded();
  const pickerApi = window.google?.picker;
  if (!pickerApi) {
    throw new Error('Google Picker is unavailable right now. Try selecting from Recent Sheets or paste a link.');
  }

  const pickerOrigin =
    window.location.ancestorOrigins && window.location.ancestorOrigins.length > 0
      ? window.location.ancestorOrigins[window.location.ancestorOrigins.length - 1]
      : window.location.origin;

  return new Promise((resolve) => {
    const builder = new pickerApi.PickerBuilder() as unknown as {
      addView: (v: unknown) => typeof builder;
      setOAuthToken: (t: string) => typeof builder;
      setCallback: (cb: (data: { action: string; docs?: Array<{ id: string; name: string }> }) => void) => typeof builder;
      setOrigin: (o: string) => typeof builder;
      build: () => { setVisible: (visible: boolean) => void };
    };

    const picker = builder
      .addView(pickerApi.ViewId.SPREADSHEETS)
      .setOAuthToken(accessToken)
      .setOrigin(pickerOrigin)
      .setCallback((data) => {
        if (data.action === pickerApi.Action.PICKED && data.docs?.[0]) {
          resolve({ id: data.docs[0].id, name: data.docs[0].name });
        } else if (data.action === pickerApi.Action.CANCEL) {
          resolve(null);
        }
      })
      .build();

    picker.setVisible(true);
  });
}
