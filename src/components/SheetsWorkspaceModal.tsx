import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from './Icons';
import type {
  ActiveGoogleSheet,
  DriveSpreadsheetSummary,
  PendingSheetAction,
} from '../types/chat';
import {
  columnIndexToLetter,
  extractSpreadsheetId,
  parseCsvRowInput,
} from '../utils/googleSheets';

interface SheetsWorkspaceModalProps {
  hasGoogleToken: boolean;
  isSigningInGoogle: boolean;
  authNotice: string | null;
  activeSheet: ActiveGoogleSheet | null;
  recentSheets: DriveSpreadsheetSummary[];
  isLoadingRecent: boolean;
  isLoadingSheet: boolean;
  sheetsError: string | null;
  sheetsNotice: string | null;
  onGoogleSignIn: () => Promise<void>;
  onLoadRecent: () => Promise<void>;
  onBrowseDrivePicker: () => Promise<void>;
  onOpenSheetById: (spreadsheetId: string, preferredTab?: string) => Promise<void>;
  onCreateSpreadsheet: (title: string) => Promise<void>;
  onSwitchTab: (tabName: string) => Promise<void>;
  onRefreshActiveSheet: () => Promise<void>;
  onDisconnectSheet: () => void;
  onExecuteSheetAction: (action: PendingSheetAction) => Promise<boolean>;
  onClose: () => void;
}

type ModalTabMode = 'preview' | 'add_row' | 'edit_cell';

function formatShortDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function SheetsWorkspaceModal({
  hasGoogleToken,
  isSigningInGoogle,
  authNotice,
  activeSheet,
  recentSheets,
  isLoadingRecent,
  isLoadingSheet,
  sheetsError,
  sheetsNotice,
  onGoogleSignIn,
  onLoadRecent,
  onBrowseDrivePicker,
  onOpenSheetById,
  onCreateSpreadsheet,
  onSwitchTab,
  onRefreshActiveSheet,
  onDisconnectSheet,
  onExecuteSheetAction,
  onClose,
}: SheetsWorkspaceModalProps) {
  const [urlInput, setUrlInput] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [newSheetTitle, setNewSheetTitle] = useState('');
  const [showNewForm, setShowNewForm] = useState(false);
  const [showPickerView, setShowPickerView] = useState(!activeSheet);
  const [actionMode, setActionMode] = useState<ModalTabMode>('preview');

  // Add row state
  const [rowText, setRowText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Edit / clear range state
  const [cellRange, setCellRange] = useState('A1');
  const [cellValue, setCellValue] = useState('');

  // Mandatory explicit confirmation state before ANY write/update/clear mutation
  const [confirmAction, setConfirmAction] = useState<PendingSheetAction | null>(null);
  const [isApplyingConfirm, setIsApplyingConfirm] = useState(false);

  useEffect(() => {
    if (!activeSheet) {
      setShowPickerView(true);
    } else {
      setShowPickerView(false);
    }
  }, [activeSheet?.spreadsheetId]);

  useEffect(() => {
    if (hasGoogleToken && showPickerView && recentSheets.length === 0 && !isLoadingRecent) {
      void onLoadRecent();
    }
  }, [hasGoogleToken, showPickerView]);

  const maxColumns = useMemo(() => {
    if (!activeSheet || activeSheet.values.length === 0) return 0;
    return Math.min(
      20,
      activeSheet.values.reduce((max, row) => Math.max(max, row.length), 0)
    );
  }, [activeSheet]);

  const previewRows = useMemo(() => {
    if (!activeSheet) return [];
    return activeSheet.values.slice(0, 80);
  }, [activeSheet]);

  const headerHint = useMemo(() => {
    if (!activeSheet || !activeSheet.values[0] || activeSheet.values[0].length === 0) return '';
    return activeSheet.values[0].slice(0, 8).filter(Boolean).join(', ');
  }, [activeSheet]);

  const handleOpenUrl = async (event: FormEvent) => {
    event.preventDefault();
    setUrlError(null);
    const id = extractSpreadsheetId(urlInput);
    if (!id) {
      setUrlError('Paste a valid Google Sheets link or spreadsheet ID.');
      return;
    }
    await onOpenSheetById(id);
    setUrlInput('');
  };

  const handleCreateSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const cleaned = newSheetTitle.trim();
    if (!cleaned) {
      setUrlError('Enter a name for the new spreadsheet.');
      return;
    }
    setUrlError(null);
    await onCreateSpreadsheet(cleaned);
    setNewSheetTitle('');
    setShowNewForm(false);
  };

  const queueAddRowConfirm = (event: FormEvent) => {
    event.preventDefault();
    if (!activeSheet) return;
    setFormError(null);
    const parsed = parseCsvRowInput(rowText).filter((_, i, arr) => {
      // Keep internal empty cells, only skip completely blank row
      return arr.some((c) => c.length > 0);
    });
    if (parsed.length === 0) {
      setFormError('Enter at least one value (use commas between columns).');
      return;
    }
    setConfirmAction({
      id: `modal-append-${Date.now()}`,
      operation: 'append_rows',
      spreadsheetId: activeSheet.spreadsheetId,
      spreadsheetTitle: activeSheet.title,
      tabName: activeSheet.activeTab,
      values: [parsed],
      summary: `Add 1 new row to "${activeSheet.activeTab}"`,
    });
  };

  const queueUpdateCellConfirm = (event: FormEvent) => {
    event.preventDefault();
    if (!activeSheet) return;
    setFormError(null);
    const range = cellRange.trim().toUpperCase();
    if (!/^[A-Z]{1,3}\d{1,7}(?::[A-Z]{1,3}\d{1,7})?$/.test(range)) {
      setFormError('Enter a valid cell or range like B2 or A1:C1.');
      return;
    }
    const rowValues = range.includes(':') ? parseCsvRowInput(cellValue) : [cellValue];
    setConfirmAction({
      id: `modal-update-${Date.now()}`,
      operation: 'update_range',
      spreadsheetId: activeSheet.spreadsheetId,
      spreadsheetTitle: activeSheet.title,
      tabName: activeSheet.activeTab,
      range,
      values: [rowValues],
      summary: `Update ${range} in "${activeSheet.activeTab}"`,
    });
  };

  const queueClearRangeConfirm = () => {
    if (!activeSheet) return;
    setFormError(null);
    const range = cellRange.trim().toUpperCase();
    if (!/^[A-Z]{1,3}\d{1,7}(?::[A-Z]{1,3}\d{1,7})?$/.test(range)) {
      setFormError('Enter a valid cell or range like B2 or A2:C5 to clear.');
      return;
    }
    setConfirmAction({
      id: `modal-clear-${Date.now()}`,
      operation: 'clear_range',
      spreadsheetId: activeSheet.spreadsheetId,
      spreadsheetTitle: activeSheet.title,
      tabName: activeSheet.activeTab,
      range,
      summary: `Clear ${range} in "${activeSheet.activeTab}"`,
    });
  };

  const handleConfirmExecute = async () => {
    if (!confirmAction) return;
    setIsApplyingConfirm(true);
    try {
      const ok = await onExecuteSheetAction(confirmAction);
      if (ok) {
        setConfirmAction(null);
        setRowText('');
        setCellValue('');
        setActionMode('preview');
      }
    } finally {
      setIsApplyingConfirm(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#020611]/80 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheets-modal-title"
    >
      <div className="relative w-full sm:max-w-2xl max-h-[90dvh] bg-[#0B152C] border border-[#D4AF37]/30 rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-[#24396B]" aria-hidden="true" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#D4AF37]/15 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#13254B] border border-[#D4AF37]/35 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4.5 h-4.5 text-[#E5C158]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="sheets-modal-title"
                className="text-base font-bold tracking-[0.04em] text-[#F4DE96] truncate"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Google Sheets Live
              </h2>
              <p className="text-[11px] text-[#94A3B8] truncate">
                Read, ask by voice, and edit with confirmation
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Google Sheets workspace"
            className="min-h-[42px] min-w-[42px] -mr-2 rounded-xl text-[#94A3B8] hover:text-[#F4F6FA] hover:bg-[#14254B] flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Error / Notice banners */}
          {(sheetsError || authNotice) && (
            <div
              role="alert"
              className="rounded-xl bg-rose-950/45 border border-rose-400/35 px-3.5 py-2.5 text-xs text-rose-100 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="leading-snug">{sheetsError || authNotice}</p>
                {hasGoogleToken && activeSheet && (
                  <button
                    type="button"
                    onClick={() => void onRefreshActiveSheet()}
                    className="text-[11px] font-semibold text-[#F4DE96] hover:underline"
                  >
                    Try again
                  </button>
                )}
              </div>
            </div>
          )}

          {sheetsNotice && !sheetsError && (
            <div className="rounded-xl bg-emerald-950/35 border border-emerald-400/35 px-3.5 py-2 text-xs text-emerald-100 flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
              <span>{sheetsNotice}</span>
            </div>
          )}

          {/* Signed-out / needs Google Sheets permission screen */}
          {!hasGoogleToken ? (
            <div
              className="p-5 rounded-2xl bg-[#060D1F] border border-[#D4AF37]/25 space-y-4 text-center"
              data-testid="sheets-signin-gate"
            >
              <div className="mx-auto w-12 h-12 rounded-2xl bg-[#13254B] border border-[#D4AF37]/35 flex items-center justify-center">
                <FileSpreadsheet className="w-6 h-6 text-[#E5C158]" aria-hidden="true" />
              </div>
              <div className="space-y-1.5 max-w-sm mx-auto">
                <h3 className="text-sm font-semibold text-[#F4DE96]">
                  Connect Google Sheets &amp; Drive
                </h3>
                <p className="text-xs text-[#94A3B8] leading-relaxed">
                  With your permission, pick any Google Sheet, ask live questions by voice or chat (totals, lookups, summaries), and add or update rows with confirmation.
                </p>
              </div>
              <button
                type="button"
                disabled={isSigningInGoogle}
                onClick={() => void onGoogleSignIn()}
                data-testid="sheets-google-signin-btn"
                className="mx-auto w-full max-w-xs min-h-[44px] px-4 rounded-xl bg-white hover:bg-[#F8FAFC] active:scale-[0.99] text-[#1F1F1F] border border-[#DADCE0] font-medium text-sm flex items-center justify-center gap-2.5 transition-all disabled:opacity-65"
              >
                <svg
                  version="1.1"
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 48 48"
                  className="w-4 h-4 shrink-0"
                  aria-hidden="true"
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
                <span>{isSigningInGoogle ? 'Connecting...' : 'Sign in with Google'}</span>
              </button>
            </div>
          ) : showPickerView || !activeSheet ? (
            /* Picker / Connect View */
            <div className="space-y-4">
              {activeSheet && (
                <button
                  type="button"
                  onClick={() => setShowPickerView(false)}
                  className="text-xs font-medium text-[#E5C158] hover:underline"
                >
                  ← Back to {activeSheet.title}
                </button>
              )}

              {/* Primary Drive Actions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={isLoadingSheet}
                  onClick={() => void onBrowseDrivePicker()}
                  className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-sm font-semibold hover:brightness-105 flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                  <span>Browse Google Drive</span>
                </button>

                <button
                  type="button"
                  disabled={isLoadingSheet}
                  onClick={() => {
                    setShowNewForm((prev) => !prev);
                    setUrlError(null);
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-[#13254B] border border-[#D4AF37]/35 text-sm font-semibold text-[#F4DE96] hover:bg-[#19305E] flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>New Spreadsheet</span>
                </button>
              </div>

              {showNewForm && (
                <form
                  onSubmit={(e) => void handleCreateSubmit(e)}
                  className="p-3.5 rounded-xl bg-[#060D1F] border border-[#D4AF37]/30 flex flex-col sm:flex-row gap-2"
                >
                  <input
                    type="text"
                    value={newSheetTitle}
                    onChange={(e) => setNewSheetTitle(e.target.value)}
                    placeholder="Sheet name (e.g. Daily Sales)"
                    maxLength={100}
                    className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#0B152C] border border-[#24396B] text-sm text-[#F4F6FA] placeholder-[#64748B] focus:outline-none focus:border-[#E5C158]"
                  />
                  <button
                    type="submit"
                    disabled={isLoadingSheet}
                    className="min-h-[42px] px-4 rounded-xl bg-[#D4AF37] text-[#060D1F] text-xs font-semibold hover:brightness-105 shrink-0 disabled:opacity-55"
                  >
                    Create
                  </button>
                </form>
              )}

              {/* Paste Link / ID */}
              <form onSubmit={(e) => void handleOpenUrl(e)} className="space-y-2">
                <label
                  htmlFor="sheet-url-input"
                  className="block text-xs font-medium text-[#CBD5E1]"
                >
                  Or paste a Google Sheet link or ID
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="sheet-url-input"
                    type="text"
                    value={urlInput}
                    onChange={(e) => {
                      setUrlInput(e.target.value);
                      setUrlError(null);
                    }}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#060D1F] border border-[#24396B] text-sm text-[#F4F6FA] placeholder-[#64748B] focus:outline-none focus:border-[#E5C158]"
                  />
                  <button
                    type="submit"
                    disabled={isLoadingSheet}
                    className="min-h-[42px] px-4 rounded-xl bg-[#13254B] border border-[#D4AF37]/35 text-xs font-semibold text-[#F4DE96] hover:bg-[#1A3160] shrink-0 disabled:opacity-55"
                  >
                    {isLoadingSheet ? 'Opening...' : 'Open Sheet'}
                  </button>
                </div>
                {urlError && (
                  <p className="text-xs text-rose-300" role="alert">
                    {urlError}
                  </p>
                )}
              </form>

              {/* Recent Spreadsheets from Drive */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-[#CBD5E1]">
                    Recent Google Sheets
                  </h3>
                  <button
                    type="button"
                    disabled={isLoadingRecent}
                    onClick={() => void onLoadRecent()}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#E5C158] hover:underline disabled:opacity-55"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${isLoadingRecent ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>Refresh</span>
                  </button>
                </div>

                {isLoadingRecent ? (
                  <div className="space-y-2">
                    {[1, 2, 3].map((idx) => (
                      <div
                        key={idx}
                        className="h-12 rounded-xl bg-[#060D1F] border border-[#1E325D] animate-pulse"
                      />
                    ))}
                  </div>
                ) : recentSheets.length === 0 ? (
                  <div className="rounded-xl bg-[#060D1F] border border-[#1E325D] px-4 py-5 text-center text-xs text-[#94A3B8]">
                    No Google Sheets found in this Drive yet. Create one above or paste a link.
                  </div>
                ) : (
                  <ul className="divide-y divide-[#1E325D]/70 rounded-xl border border-[#1E325D] bg-[#060D1F] overflow-hidden">
                    {recentSheets.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          disabled={isLoadingSheet}
                          onClick={() => void onOpenSheetById(item.id)}
                          className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#101E3D] transition-colors disabled:opacity-60"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <FileSpreadsheet
                              className="w-4 h-4 text-[#E5C158] shrink-0"
                              aria-hidden="true"
                            />
                            <span className="text-sm text-[#F4F6FA] truncate">{item.name}</span>
                          </span>
                          {item.modifiedTime && (
                            <span className="text-[11px] text-[#94A3B8] shrink-0 tabular-nums">
                              {formatShortDate(item.modifiedTime)}
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : (
            /* Active Sheet Workspace View */
            <div className="space-y-3.5">
              {/* Sheet Header Bar */}
              <div className="p-3.5 rounded-2xl bg-[#060D1F] border border-[#D4AF37]/28 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
                      <p className="text-sm font-semibold text-[#F4DE96] truncate">
                        {activeSheet.title}
                      </p>
                    </div>
                    <p className="text-[11px] text-[#94A3B8] mt-0.5 tabular-nums">
                      Live in Chat · {activeSheet.values.length} rows loaded from &ldquo;{activeSheet.activeTab}&rdquo;
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isLoadingSheet}
                      onClick={() => void onRefreshActiveSheet()}
                      aria-label="Refresh sheet data"
                      className="min-h-[34px] px-2.5 rounded-lg bg-[#13254B] border border-[#24396B] text-[11px] font-medium text-[#CBD5E1] hover:text-[#F4DE96] inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${isLoadingSheet ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>Refresh</span>
                    </button>
                    <a
                      href={activeSheet.spreadsheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[34px] px-2.5 rounded-lg bg-[#13254B] border border-[#24396B] text-[11px] font-medium text-[#CBD5E1] hover:text-[#F4DE96] inline-flex items-center gap-1"
                    >
                      <span>Open</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setShowPickerView(true)}
                      className="min-h-[34px] px-2.5 rounded-lg border border-[#24396B] text-[11px] font-medium text-[#CBD5E1] hover:text-[#F4DE96]"
                    >
                      Switch
                    </button>
                  </div>
                </div>

                {/* Real Tab Switcher */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {activeSheet.tabs.map((tab) => {
                    const selected = tab.title === activeSheet.activeTab;
                    return (
                      <button
                        key={tab.sheetId}
                        type="button"
                        disabled={isLoadingSheet}
                        onClick={() => void onSwitchTab(tab.title)}
                        className={`min-h-[32px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                          selected
                            ? 'bg-[#D4AF37] text-[#060D1F] font-semibold'
                            : 'bg-[#0B152C] border border-[#1E325D] text-[#CBD5E1] hover:border-[#D4AF37]/40'
                        }`}
                      >
                        {tab.title}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Action Mode Switcher */}
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#060D1F] border border-[#1E325D]">
                {(
                  [
                    { id: 'preview', label: 'Live Table' },
                    { id: 'add_row', label: '+ Add Row' },
                    { id: 'edit_cell', label: 'Edit / Clear' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActionMode(tab.id);
                      setFormError(null);
                    }}
                    className={`min-h-[36px] px-2 rounded-lg text-xs font-semibold transition-colors ${
                      actionMode === tab.id
                        ? 'bg-[#13254B] text-[#F4DE96] border border-[#D4AF37]/40'
                        : 'text-[#94A3B8] hover:text-[#F4F6FA]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {actionMode === 'add_row' ? (
                <form
                  onSubmit={queueAddRowConfirm}
                  className="p-4 rounded-2xl bg-[#060D1F] border border-[#1E325D] space-y-3"
                >
                  <div className="space-y-1">
                    <label
                      htmlFor="sheet-new-row-input"
                      className="block text-xs font-semibold text-[#F4DE96]"
                    >
                      New Row Values (comma-separated)
                    </label>
                    {headerHint && (
                      <p className="text-[11px] text-[#94A3B8]">
                        Columns in row 1: <span className="text-[#CBD5E1]">{headerHint}</span>
                      </p>
                    )}
                  </div>
                  <input
                    id="sheet-new-row-input"
                    type="text"
                    value={rowText}
                    onChange={(e) => {
                      setRowText(e.target.value);
                      setFormError(null);
                    }}
                    placeholder="e.g. Priya, 5000, Rajkot"
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B152C] border border-[#24396B] text-sm text-[#F4F6FA] placeholder-[#64748B] focus:outline-none focus:border-[#E5C158]"
                  />
                  {formError && (
                    <p className="text-xs text-rose-300" role="alert">
                      {formError}
                    </p>
                  )}
                  <button
                    type="submit"
                    className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-xs font-semibold hover:brightness-105"
                  >
                    Review &amp; Add Row
                  </button>
                </form>
              ) : actionMode === 'edit_cell' ? (
                <form
                  onSubmit={queueUpdateCellConfirm}
                  className="p-4 rounded-2xl bg-[#060D1F] border border-[#1E325D] space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label
                        htmlFor="sheet-cell-range"
                        className="block text-xs font-medium text-[#CBD5E1] mb-1"
                      >
                        Cell / Range
                      </label>
                      <input
                        id="sheet-cell-range"
                        type="text"
                        value={cellRange}
                        onChange={(e) => {
                          setCellRange(e.target.value);
                          setFormError(null);
                        }}
                        placeholder="B2"
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B152C] border border-[#24396B] text-sm text-[#F4F6FA] uppercase focus:outline-none focus:border-[#E5C158]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="sheet-cell-value"
                        className="block text-xs font-medium text-[#CBD5E1] mb-1"
                      >
                        New Value (comma-separated for a row range)
                      </label>
                      <input
                        id="sheet-cell-value"
                        type="text"
                        value={cellValue}
                        onChange={(e) => setCellValue(e.target.value)}
                        placeholder="e.g. Paid"
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B152C] border border-[#24396B] text-sm text-[#F4F6FA] placeholder-[#64748B] focus:outline-none focus:border-[#E5C158]"
                      />
                    </div>
                  </div>
                  {formError && (
                    <p className="text-xs text-rose-300" role="alert">
                      {formError}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-xs font-semibold hover:brightness-105"
                    >
                      Review &amp; Update
                    </button>
                    <button
                      type="button"
                      onClick={queueClearRangeConfirm}
                      className="min-h-[40px] px-3.5 rounded-xl border border-rose-400/40 text-xs font-semibold text-rose-200 hover:bg-rose-500/15 inline-flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Clear Range</span>
                    </button>
                  </div>
                </form>
              ) : (
                /* Compact Live Table Preview */
                <div className="rounded-xl border border-[#1E325D] bg-[#060D1F] overflow-hidden">
                  {isLoadingSheet ? (
                    <div className="p-8 flex items-center justify-center gap-2 text-xs text-[#CBD5E1]">
                      <Loader2 className="w-4 h-4 animate-spin text-[#E5C158]" aria-hidden="true" />
                      <span>Loading live sheet data...</span>
                    </div>
                  ) : previewRows.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#94A3B8]">
                      This tab is empty. Tap <strong>+ Add Row</strong> or ask the AI in chat to add rows.
                    </div>
                  ) : (
                    <div className="max-h-[260px] overflow-auto">
                      <table className="w-full border-collapse text-xs">
                        <thead className="sticky top-0 bg-[#101E3D] z-10">
                          <tr>
                            <th className="w-9 px-2 py-2 border-b border-r border-[#1E325D] text-[#94A3B8] font-medium tabular-nums">
                              #
                            </th>
                            {Array.from({ length: maxColumns }, (_, c) => (
                              <th
                                key={c}
                                className="px-2.5 py-2 border-b border-r border-[#1E325D] text-left font-semibold text-[#F4DE96] whitespace-nowrap"
                              >
                                {columnIndexToLetter(c)}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {previewRows.map((row, rIdx) => (
                            <tr key={rIdx} className={rIdx === 0 ? 'bg-[#0D1A35]' : 'hover:bg-[#0B1730]'}>
                              <td className="px-2 py-1.5 border-b border-r border-[#1E325D]/70 text-[#94A3B8] text-center tabular-nums">
                                {rIdx + 1}
                              </td>
                              {Array.from({ length: maxColumns }, (_, cIdx) => (
                                <td
                                  key={cIdx}
                                  className="px-2.5 py-1.5 border-b border-r border-[#1E325D]/70 text-[#E2E8F0] whitespace-nowrap max-w-[200px] truncate"
                                >
                                  {row[cIdx] ?? ''}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <p className="text-[11px] text-[#94A3B8]">
                  Ask by voice or text in chat: e.g. &ldquo;Total ketlo?&rdquo; or &ldquo;Navo row add karo...&rdquo;
                </p>
                <button
                  type="button"
                  onClick={onDisconnectSheet}
                  className="text-[11px] font-medium text-rose-300 hover:underline shrink-0"
                >
                  Disconnect Sheet
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="px-5 py-3 border-t border-[#D4AF37]/15 bg-[#091226] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 text-[11px] text-[#94A3B8]">
            <a
              href="/privacy"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#F4DE96] hover:underline whitespace-nowrap"
            >
              Privacy Policy
            </a>
            <span aria-hidden="true">·</span>
            <a
              href="/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#F4DE96] hover:underline whitespace-nowrap"
            >
              Terms
            </a>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-xs font-semibold hover:brightness-105"
          >
            {activeSheet ? 'Done · Ask in Chat' : 'Close'}
          </button>
        </div>

        {/* Mandatory Explicit Confirmation Overlay before any Sheets mutation */}
        {confirmAction && (
          <div
            className="absolute inset-0 z-20 bg-[#020611]/85 backdrop-blur-xs flex items-center justify-center p-4"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="sheet-confirm-title"
          >
            <div className="w-full max-w-sm rounded-2xl bg-[#0B152C] border border-[#E5C158]/45 p-5 space-y-3.5 shadow-2xl">
              <h3
                id="sheet-confirm-title"
                className="text-sm font-bold text-[#F4DE96]"
              >
                Confirm Google Sheet Change
              </h3>
              <p className="text-xs text-[#E2E8F0] leading-relaxed">
                {confirmAction.summary} in <strong>{confirmAction.spreadsheetTitle}</strong>
                {confirmAction.range ? ` (${confirmAction.tabName}!${confirmAction.range})` : ''}.
              </p>
              {confirmAction.values && confirmAction.values.length > 0 && (
                <div className="rounded-xl bg-[#060D1F] border border-[#1E325D] p-2.5 text-[11px] text-[#CBD5E1] font-mono overflow-x-auto">
                  {confirmAction.values.map((r, i) => (
                    <div key={i} className="whitespace-nowrap">
                      {r.join(' | ')}
                    </div>
                  ))}
                </div>
              )}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={isApplyingConfirm}
                  onClick={() => setConfirmAction(null)}
                  className="min-h-[38px] px-4 rounded-xl border border-[#24396B] text-xs font-medium text-[#CBD5E1] hover:text-white disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isApplyingConfirm}
                  onClick={() => void handleConfirmExecute()}
                  className="min-h-[38px] px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-xs font-semibold hover:brightness-105 inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  {isApplyingConfirm && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                  <span>
                    {confirmAction.operation === 'clear_range' ? 'Confirm Clear' : 'Confirm & Save'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
