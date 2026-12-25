import { useMemo, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import type { PendingSheetAction } from '../types/chat';
import {
  columnIndexToLetter,
  exportSheetToCsv,
  exportWorkbookToXlsxBytes,
  filterWorkbookRows,
  getDownloadBaseName,
  parseA1RangeBounds,
  parseWorkbookFromBytes,
  triggerWorkbookFileDownload,
  type LocalWorkbook,
} from '../utils/excelWorkbook';
import { parseCsvRowInput } from '../utils/googleSheets';
import {
  AlertCircle,
  Check,
  Download,
  FileSpreadsheet,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from './Icons';

interface ExcelWorkspaceModalProps {
  activeWorkbook: LocalWorkbook | null;
  savedWorkbooks?: LocalWorkbook[];
  onSelectSavedWorkbook?: (workbookId: string) => void;
  onDeleteSavedWorkbook?: (workbookId: string) => void;
  onLoadWorkbook: (workbook: LocalWorkbook) => void;
  onCreateBlankWorkbook: (fileName: string) => void;
  onSwitchTab: (tabName: string) => void;
  onApplyAction: (action: PendingSheetAction) => { ok: boolean; error?: string };
  onCloseWorkbook: () => void;
  onRunQuickPrompt: (prompt: string) => void;
  onClose: () => void;
}

const PREVIEW_ROW_LIMIT = 150;

export function ExcelWorkspaceModal({
  activeWorkbook,
  savedWorkbooks = [],
  onSelectSavedWorkbook,
  onDeleteSavedWorkbook,
  onLoadWorkbook,
  onCreateBlankWorkbook,
  onSwitchTab,
  onApplyAction,
  onCloseWorkbook,
  onRunQuickPrompt,
  onClose,
}: ExcelWorkspaceModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [newFileName, setNewFileName] = useState('my-sheet');

  const [searchQuery, setSearchQuery] = useState('');
  const [editorMode, setEditorMode] = useState<'none' | 'add' | 'edit'>('none');
  const [rowText, setRowText] = useState('');
  const [cellRange, setCellRange] = useState('');
  const [cellValue, setCellValue] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<PendingSheetAction | null>(null);

  const activeSheet = useMemo(() => {
    if (!activeWorkbook) return null;
    return (
      activeWorkbook.sheets.find((s) => s.name === activeWorkbook.activeTab) ??
      activeWorkbook.sheets[0] ??
      null
    );
  }, [activeWorkbook]);

  const filteredRows = useMemo(() => {
    if (!activeSheet) return [];
    return filterWorkbookRows(activeSheet.rows, searchQuery);
  }, [activeSheet, searchQuery]);

  const visibleRows = filteredRows.slice(0, PREVIEW_ROW_LIMIT);

  const maxColumns = useMemo(() => {
    if (!activeSheet) return 0;
    return Math.min(
      30,
      Math.max(
        1,
        activeSheet.rows.reduce((max, r) => Math.max(max, r.length), 0)
      )
    );
  }, [activeSheet]);

  const handleFile = async (file: File | null | undefined) => {
    if (!file) return;
    setUploadError(null);
    setNotice(null);
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.xlsx') && !lower.endsWith('.xls') && !lower.endsWith('.csv')) {
      setUploadError('Please select an Excel (.xlsx / .xls) or CSV (.csv) file.');
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseWorkbookFromBytes(buffer, file.name);
      onLoadWorkbook(parsed);
      setSearchQuery('');
      setEditorMode('none');
      setNotice(`Loaded "${parsed.fileName}" (${parsed.sheets[0]?.rows.length ?? 0} rows).`);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not read this file.');
    }
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    void handleFile(file);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    void handleFile(file);
  };

  const handleCreateSubmit = (event: FormEvent) => {
    event.preventDefault();
    setUploadError(null);
    const trimmed = newFileName.trim() || 'my-sheet';
    onCreateBlankWorkbook(trimmed);
    setSearchQuery('');
    setEditorMode('add');
    setNotice(`Created "${trimmed}.xlsx". Add rows below or ask AI in chat.`);
  };

  const queueAppendRow = (event: FormEvent) => {
    event.preventDefault();
    if (!activeWorkbook || !activeSheet) return;
    setFormError(null);
    const parsed = parseCsvRowInput(rowText);
    if (!parsed.some((c) => c.length > 0)) {
      setFormError('Enter at least one value (use commas between columns).');
      return;
    }
    setConfirmAction({
      id: `xl-add-${Date.now()}`,
      operation: 'append_rows',
      spreadsheetId: activeWorkbook.id,
      spreadsheetTitle: activeWorkbook.fileName,
      tabName: activeSheet.name,
      values: [parsed],
      summary: `Add 1 new row to "${activeSheet.name}"`,
    });
  };

  const queueUpdateCell = (event: FormEvent) => {
    event.preventDefault();
    if (!activeWorkbook || !activeSheet) return;
    setFormError(null);
    const range = cellRange.trim().toUpperCase();
    if (!parseA1RangeBounds(range)) {
      setFormError('Enter a valid cell or range like B2 or A2:C2.');
      return;
    }
    const rowValues = range.includes(':') ? parseCsvRowInput(cellValue) : [cellValue];
    setConfirmAction({
      id: `xl-edit-${Date.now()}`,
      operation: 'update_range',
      spreadsheetId: activeWorkbook.id,
      spreadsheetTitle: activeWorkbook.fileName,
      tabName: activeSheet.name,
      range,
      values: [rowValues],
      summary: `Update ${range} in "${activeSheet.name}"`,
    });
  };

  const queueClearRange = () => {
    if (!activeWorkbook || !activeSheet) return;
    setFormError(null);
    const range = cellRange.trim().toUpperCase();
    if (!parseA1RangeBounds(range)) {
      setFormError('Enter a valid cell or range like B2 or A2:C5 to clear.');
      return;
    }
    setConfirmAction({
      id: `xl-clear-${Date.now()}`,
      operation: 'clear_range',
      spreadsheetId: activeWorkbook.id,
      spreadsheetTitle: activeWorkbook.fileName,
      tabName: activeSheet.name,
      range,
      summary: `Clear ${range} in "${activeSheet.name}"`,
    });
  };

  const executeConfirmedAction = () => {
    if (!confirmAction) return;
    const result = onApplyAction(confirmAction);
    if (!result.ok) {
      setFormError(result.error || 'Could not apply change.');
      setConfirmAction(null);
      return;
    }
    setConfirmAction(null);
    setRowText('');
    setCellValue('');
    setCellRange('');
    setEditorMode('none');
    setNotice('Change applied. Click Download .xlsx to save the updated file.');
  };

  const handleDownloadXlsx = () => {
    if (!activeWorkbook) return;
    const bytes = exportWorkbookToXlsxBytes(activeWorkbook);
    const base = getDownloadBaseName(activeWorkbook.fileName);
    triggerWorkbookFileDownload(
      bytes,
      `${base}.xlsx`,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    setNotice(`Downloaded "${base}.xlsx".`);
  };

  const handleDownloadCsv = () => {
    if (!activeWorkbook || !activeSheet) return;
    const csv = exportSheetToCsv(activeSheet);
    const base = getDownloadBaseName(activeWorkbook.fileName);
    const safeTab = activeSheet.name.replace(/[^\w-]+/g, '-').toLowerCase() || 'sheet';
    triggerWorkbookFileDownload(
      csv,
      `${base}-${safeTab}.csv`,
      'text/csv;charset=utf-8'
    );
    setNotice(`Downloaded "${base}-${safeTab}.csv".`);
  };

  const runPrompt = (prompt: string) => {
    onRunQuickPrompt(prompt);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#02050E]/80 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="excel-modal-title"
      data-testid="excel-workspace-modal"
    >
      <div className="w-full sm:max-w-3xl max-h-[92dvh] bg-[#0B152C] border border-[#D4AF37]/35 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#D4AF37]/16 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#13254B] border border-[#D4AF37]/35 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4 text-[#E5C158]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="excel-modal-title"
                className="font-display text-base sm:text-lg font-semibold text-[#F4DE96] truncate"
              >
                Excel / CSV Workspace
              </h2>
              <p className="text-[11px] text-[#94A3B8] truncate">
                No Google login needed · Runs privately on your device
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Excel workspace"
            className="min-h-[40px] min-w-[40px] rounded-xl text-[#CBD5E1] hover:text-white hover:bg-[#14274E] flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Hidden reusable file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={handleInputChange}
          data-testid="excel-file-input"
          className="sr-only"
          aria-label="Upload Excel or CSV file"
        />

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {uploadError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-rose-950/45 border border-rose-400/35 px-3.5 py-2.5 text-xs text-rose-100"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" aria-hidden="true" />
              <span>{uploadError}</span>
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="flex items-center justify-between gap-2 rounded-xl bg-emerald-950/35 border border-emerald-400/35 px-3.5 py-2 text-xs text-emerald-100"
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <Check className="w-3.5 h-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
                <span className="truncate">{notice}</span>
              </span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss notice"
                className="text-emerald-200/80 hover:text-white shrink-0"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {!activeWorkbook || !activeSheet ? (
            <div className="space-y-4">
              {/* Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center transition-colors ${
                  isDragging
                    ? 'border-[#E5C158] bg-[#13254B]/70'
                    : 'border-[#D4AF37]/35 bg-[#060D1F]'
                }`}
              >
                <div className="w-12 h-12 rounded-2xl bg-[#13254B] border border-[#D4AF37]/30 flex items-center justify-center mx-auto mb-3">
                  <Upload className="w-5 h-5 text-[#E5C158]" aria-hidden="true" />
                </div>
                <p className="text-sm font-semibold text-[#F4F6FA]">
                  Upload any Excel or CSV file
                </p>
                <p className="text-xs text-[#94A3B8] mt-1">
                  Supports <span className="text-[#CBD5E1]">.xlsx, .xls, .csv</span> up to 10 MB
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  data-testid="excel-upload-btn"
                  className="mt-4 min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-sm font-semibold hover:brightness-105 inline-flex items-center gap-2 transition-all"
                >
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  <span>Choose Excel / CSV File</span>
                </button>
              </div>

              {/* Create blank workbook */}
              <form
                onSubmit={handleCreateSubmit}
                className="rounded-2xl bg-[#060D1F] border border-[#1E325D] p-4 space-y-2.5"
              >
                <label
                  htmlFor="excel-new-name"
                  className="block text-xs font-semibold text-[#F4DE96]"
                >
                  Or create a new blank Excel sheet
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="excel-new-name"
                    type="text"
                    value={newFileName}
                    onChange={(e) => setNewFileName(e.target.value)}
                    placeholder="e.g. shop-hisab"
                    maxLength={60}
                    className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#0B152C] border border-[#24396B] text-sm text-[#F4F6FA] placeholder-[#64748B] focus:outline-none focus:border-[#E5C158]"
                  />
                  <button
                    type="submit"
                    data-testid="excel-create-blank-btn"
                    className="min-h-[42px] px-4 rounded-xl border border-[#D4AF37]/45 bg-[#13254B] text-[#F4DE96] text-xs font-semibold hover:bg-[#193262] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Create Sheet</span>
                  </button>
                </div>
              </form>

              {/* Stored Local Files Switcher */}
              {savedWorkbooks.length > 0 && (
                <div
                  className="rounded-2xl bg-[#060D1F] border border-[#1E325D] p-4 space-y-2.5"
                  data-testid="excel-saved-files-list"
                >
                  <p className="text-xs font-semibold text-[#F4DE96]">
                    Saved Files on this Device ({savedWorkbooks.length})
                  </p>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {savedWorkbooks.map((wb) => {
                      const rowCount =
                        wb.sheets.find((s) => s.name === wb.activeTab)?.rows.length ?? 0;
                      return (
                        <div
                          key={wb.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0B152C] border border-[#1E325D]"
                        >
                          <button
                            type="button"
                            onClick={() => onSelectSavedWorkbook?.(wb.id)}
                            className="flex items-center gap-2 min-w-0 flex-1 text-left"
                          >
                            <FileSpreadsheet
                              className="w-4 h-4 text-[#E5C158] shrink-0"
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#F4F6FA] truncate">
                                {wb.fileName}
                              </p>
                              <p className="text-[11px] text-[#94A3B8] tabular-nums">
                                {rowCount} rows
                              </p>
                            </div>
                          </button>
                          {onDeleteSavedWorkbook && (
                            <button
                              type="button"
                              onClick={() => onDeleteSavedWorkbook(wb.id)}
                              aria-label={`Delete ${wb.fileName}`}
                              className="min-h-[34px] min-w-[34px] rounded-lg text-[#94A3B8] hover:text-rose-300 hover:bg-rose-950/40 flex items-center justify-center shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3.5">
              {/* Active File Header + Download Bar */}
              <div className="rounded-2xl bg-[#060D1F] border border-[#D4AF37]/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#F4DE96] truncate">
                    {activeWorkbook.fileName}
                  </p>
                  <p className="text-[11px] text-[#94A3B8] tabular-nums">
                    {activeSheet.rows.length} rows · {maxColumns} cols
                    {activeWorkbook.modifiedCount > 0 && (
                      <span className="text-[#E5C158] font-medium">
                        {' '}
                        · {activeWorkbook.modifiedCount} edit{activeWorkbook.modifiedCount === 1 ? '' : 's'} ready to download
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleDownloadXlsx}
                    data-testid="excel-download-xlsx-btn"
                    className="min-h-[36px] px-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-xs font-semibold hover:brightness-105 inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>.xlsx</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadCsv}
                    data-testid="excel-download-csv-btn"
                    className="min-h-[36px] px-3 rounded-xl bg-[#13254B] border border-[#D4AF37]/35 text-[#F4DE96] text-xs font-semibold hover:bg-[#193262] inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>.csv</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[36px] px-2.5 rounded-xl border border-[#24396B] text-[#CBD5E1] hover:text-white text-xs font-medium inline-flex items-center gap-1"
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Replace</span>
                  </button>
                  <button
                    type="button"
                    onClick={onCloseWorkbook}
                    aria-label="Close loaded Excel file"
                    className="min-h-[36px] px-2.5 rounded-xl border border-[#24396B] text-[#CBD5E1] hover:text-rose-200 hover:border-rose-400/40 text-xs font-medium"
                  >
                    Close
                  </button>
                </div>
              </div>

              {/* Quick Saved Files Switcher when multiple files are stored */}
              {savedWorkbooks.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  <span className="text-[11px] text-[#94A3B8] whitespace-nowrap shrink-0 mr-1">
                    Saved:
                  </span>
                  {savedWorkbooks.map((wb) => {
                    const isCurrent = wb.id === activeWorkbook.id;
                    return (
                      <button
                        key={wb.id}
                        type="button"
                        onClick={() => onSelectSavedWorkbook?.(wb.id)}
                        className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 border transition-colors ${
                          isCurrent
                            ? 'bg-[#14274E] border-[#D4AF37]/60 text-[#F4DE96]'
                            : 'bg-[#060D1F] border-[#1E325D] text-[#CBD5E1] hover:text-[#F4DE96]'
                        }`}
                      >
                        {wb.fileName}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Multi-Sheet Tab Switcher */}
              {activeWorkbook.sheets.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Excel sheet tabs">
                  {activeWorkbook.sheets.map((sheet) => {
                    const selected = sheet.name === activeSheet.name;
                    return (
                      <button
                        key={sheet.name}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => {
                          onSwitchTab(sheet.name);
                          setSearchQuery('');
                        }}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                          selected
                            ? 'bg-[#D4AF37] border-[#E5C158] text-[#060D1F] font-semibold'
                            : 'bg-[#060D1F] border-[#1E325D] text-[#CBD5E1] hover:text-[#F4DE96]'
                        }`}
                      >
                        {sheet.name}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Quick AI Prompt Chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: 'Summarize sheet', prompt: `Summarize my Excel file "${activeWorkbook.fileName}" (${activeSheet.name})` },
                  { label: 'Calculate totals', prompt: `Calculate totals and key averages from "${activeSheet.name}"` },
                  { label: 'Find top entries', prompt: `Show the top highest values and insights from "${activeSheet.name}"` },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => runPrompt(chip.prompt)}
                    className="min-h-[32px] px-3 rounded-lg bg-[#13254B] border border-[#D4AF37]/30 text-[11px] font-medium text-[#F4DE96] hover:bg-[#193262]"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              {/* Search + Edit Toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="relative flex-1">
                  <Search
                    className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search rows..."
                    aria-label="Search Excel rows"
                    className="w-full min-h-[38px] pl-9 pr-3 rounded-xl bg-[#060D1F] border border-[#24396B] text-xs text-[#F4F6FA] placeholder-[#64748B] focus:outline-none focus:border-[#E5C158]"
                  />
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setFormError(null);
                      setEditorMode((prev) => (prev === 'add' ? 'none' : 'add'));
                    }}
                    data-testid="excel-toggle-add-row-btn"
                    className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 ${
                      editorMode === 'add'
                        ? 'bg-[#D4AF37] border-[#E5C158] text-[#060D1F]'
                        : 'bg-[#060D1F] border-[#D4AF37]/35 text-[#F4DE96] hover:bg-[#13254B]'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Add Row</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFormError(null);
                      setEditorMode((prev) => (prev === 'edit' ? 'none' : 'edit'));
                    }}
                    data-testid="excel-toggle-edit-cell-btn"
                    className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold ${
                      editorMode === 'edit'
                        ? 'bg-[#D4AF37] border-[#E5C158] text-[#060D1F]'
                        : 'bg-[#060D1F] border-[#D4AF37]/35 text-[#F4DE96] hover:bg-[#13254B]'
                    }`}
                  >
                    Edit / Clear
                  </button>
                </div>
              </div>

              {/* Add Row Inline Form */}
              {editorMode === 'add' && (
                <form
                  onSubmit={queueAppendRow}
                  className="rounded-xl bg-[#060D1F] border border-[#D4AF37]/30 p-3 space-y-2"
                >
                  <label htmlFor="excel-add-row-input" className="block text-xs font-medium text-[#F4DE96]">
                    New Row (comma separated values)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      id="excel-add-row-input"
                      type="text"
                      value={rowText}
                      onChange={(e) => setRowText(e.target.value)}
                      placeholder="e.g. Tea, Drinks, 50, 2026-12-24, Morning"
                      className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#0B152C] border border-[#24396B] text-xs text-[#F4F6FA] placeholder-[#64748B] focus:outline-none focus:border-[#E5C158]"
                    />
                    <button
                      type="submit"
                      className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-xs font-semibold whitespace-nowrap"
                    >
                      Review & Add
                    </button>
                  </div>
                  {formError && <p className="text-[11px] text-rose-300">{formError}</p>}
                </form>
              )}

              {/* Edit / Clear Inline Form */}
              {editorMode === 'edit' && (
                <form
                  onSubmit={queueUpdateCell}
                  className="rounded-xl bg-[#060D1F] border border-[#D4AF37]/30 p-3 space-y-2.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label htmlFor="excel-cell-range" className="block text-[11px] text-[#CBD5E1] mb-1">
                        Cell / Range
                      </label>
                      <input
                        id="excel-cell-range"
                        type="text"
                        value={cellRange}
                        onChange={(e) => setCellRange(e.target.value)}
                        placeholder="B2 or A2:C2"
                        className="w-full min-h-[38px] px-3 rounded-xl bg-[#0B152C] border border-[#24396B] text-xs text-[#F4F6FA] placeholder-[#64748B] focus:outline-none focus:border-[#E5C158]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="excel-cell-value" className="block text-[11px] text-[#CBD5E1] mb-1">
                        New Value (comma-separated for ranges)
                      </label>
                      <input
                        id="excel-cell-value"
                        type="text"
                        value={cellValue}
                        onChange={(e) => setCellValue(e.target.value)}
                        placeholder="Updated value"
                        className="w-full min-h-[38px] px-3 rounded-xl bg-[#0B152C] border border-[#24396B] text-xs text-[#F4F6FA] placeholder-[#64748B] focus:outline-none focus:border-[#E5C158]"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      className="min-h-[38px] px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-xs font-semibold"
                    >
                      Review Update
                    </button>
                    <button
                      type="button"
                      onClick={queueClearRange}
                      className="min-h-[38px] px-3.5 rounded-xl border border-rose-400/40 text-rose-200 text-xs font-medium hover:bg-rose-950/40 inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Clear Range</span>
                    </button>
                  </div>
                  {formError && <p className="text-[11px] text-rose-300">{formError}</p>}
                </form>
              )}

              {/* Mandatory Confirmation Panel */}
              {confirmAction && (
                <div
                  data-testid="excel-confirm-overlay"
                  className="rounded-xl bg-[#13254B] border border-[#E5C158] p-3.5 space-y-2.5"
                >
                  <p className="text-xs font-semibold text-[#F4DE96]">
                    Confirm change: {confirmAction.summary}
                  </p>
                  {confirmAction.values && confirmAction.values.length > 0 && (
                    <div className="rounded-lg bg-[#060D1F] border border-[#1E325D] px-2.5 py-1.5 text-[11px] font-mono text-[#E2E8F0] overflow-x-auto">
                      {confirmAction.values.map((row, idx) => (
                        <div key={idx} className="whitespace-nowrap">
                          {row.join(' | ')}
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={executeConfirmedAction}
                      data-testid="excel-confirm-apply-btn"
                      className="min-h-[38px] px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-xs font-bold"
                    >
                      Confirm & Apply
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmAction(null)}
                      className="min-h-[38px] px-3.5 rounded-xl border border-[#24396B] text-xs text-[#CBD5E1] hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Live Data Table Preview */}
              <div className="rounded-2xl bg-[#060D1F] border border-[#1E325D] overflow-hidden">
                <div className="overflow-x-auto max-h-[42dvh]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-[#0F1E3E] z-10">
                      <tr>
                        <th className="px-2.5 py-2 text-[10px] font-semibold text-[#94A3B8] border-b border-r border-[#1E325D] w-10 text-center">
                          #
                        </th>
                        {Array.from({ length: maxColumns }, (_, cIdx) => (
                          <th
                            key={cIdx}
                            className="px-3 py-2 text-[10px] font-semibold text-[#F4DE96] border-b border-r border-[#1E325D] whitespace-nowrap"
                          >
                            {columnIndexToLetter(cIdx)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {visibleRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={maxColumns + 1}
                            className="px-4 py-6 text-center text-[#94A3B8]"
                          >
                            No matching rows found.
                          </td>
                        </tr>
                      ) : (
                        visibleRows.map((entry, idx) => (
                          <tr
                            key={entry.rowNumber}
                            className={
                              idx === 0 && !searchQuery
                                ? 'bg-[#102041]/80 font-semibold text-[#F4F6FA]'
                                : 'text-[#CBD5E1] hover:bg-[#0E1C38]'
                            }
                          >
                            <td className="px-2.5 py-1.5 text-[10px] text-[#64748B] border-b border-r border-[#1E325D]/70 text-center tabular-nums">
                              {entry.rowNumber}
                            </td>
                            {Array.from({ length: maxColumns }, (_, cIdx) => (
                              <td
                                key={cIdx}
                                className="px-3 py-1.5 border-b border-r border-[#1E325D]/70 whitespace-nowrap max-w-[220px] truncate"
                                title={entry.cells[cIdx] ?? ''}
                              >
                                {entry.cells[cIdx] ?? ''}
                              </td>
                            ))}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                {filteredRows.length > PREVIEW_ROW_LIMIT && (
                  <p className="px-3 py-2 text-[11px] text-[#94A3B8] border-t border-[#1E325D] text-center">
                    Showing first {PREVIEW_ROW_LIMIT} of {filteredRows.length} rows
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
