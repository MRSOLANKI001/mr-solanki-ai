import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CalendarClock,
  Check,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  Mail,
  RefreshCw,
  Search,
  X,
} from './Icons';
import {
  formatDriveFileSize,
  listCalendarEvents,
  listDriveFiles,
  listGmailMessages,
  WorkspaceApiAuthError,
  type CalendarEventSummary,
  type DriveFileSummary,
  type GmailMessageSummary,
} from '../utils/googleWorkspace';
import { isAndroidWebView } from '../utils/ownerAccess';

export type WorkspaceTab = 'gmail' | 'drive' | 'calendar';

interface WorkspaceHubModalProps {
  hasWorkspaceToken: boolean;
  userEmail?: string | null;
  isSigningIn: boolean;
  authNotice: string | null;
  onConnectGoogleWorkspace: () => Promise<void>;
  onDisconnect: () => void;
  onOpenSheetsWorkspace: () => void;
  onAskAiWithContext: (prompt: string) => void;
  onAuthExpired: (message: string) => void;
  onClose: () => void;
}

function GoogleSignInSvg() {
  return (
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
  );
}

function getDriveTypeLabel(mimeType: string): string {
  if (mimeType.includes('spreadsheet')) return 'Sheet';
  if (mimeType.includes('document')) return 'Doc';
  if (mimeType.includes('presentation')) return 'Slides';
  if (mimeType.includes('folder')) return 'Folder';
  if (mimeType.includes('pdf')) return 'PDF';
  return 'File';
}

export function WorkspaceHubModal({
  hasWorkspaceToken,
  userEmail,
  isSigningIn,
  authNotice,
  onConnectGoogleWorkspace,
  onDisconnect,
  onOpenSheetsWorkspace,
  onAskAiWithContext,
  onAuthExpired,
  onClose,
}: WorkspaceHubModalProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('gmail');
  const [searchInput, setSearchInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const inWebView = isAndroidWebView();
  const chromeWorkspaceUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/?workspace=1` : '';

  const [emails, setEmails] = useState<GmailMessageSummary[] | null>(null);
  const [driveFiles, setDriveFiles] = useState<DriveFileSummary[] | null>(null);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventSummary[] | null>(null);

  const fetchTab = useCallback(
    async (tab: WorkspaceTab, query = '') => {
      if (!hasWorkspaceToken) return;
      const { getGoogleAccessToken } = await import('../utils/googleAuth');
      const token = getGoogleAccessToken();
      if (!token) {
        onAuthExpired('Your Google Workspace session expired. Please reconnect.');
        return;
      }
      setIsLoading(true);
      setError(null);
      try {
        if (tab === 'gmail') {
          const items = await listGmailMessages(token, query, 12);
          setEmails(items);
        } else if (tab === 'drive') {
          const items = await listDriveFiles(token, query, 20);
          setDriveFiles(items);
        } else {
          const items = await listCalendarEvents(token, 15);
          setCalendarEvents(items);
        }
      } catch (err) {
        if (err instanceof WorkspaceApiAuthError) {
          onAuthExpired(err.message);
          setError(err.message);
        } else {
          setError(err instanceof Error ? err.message : 'Could not fetch Google Workspace data.');
        }
      } finally {
        setIsLoading(false);
      }
    },
    [hasWorkspaceToken, onAuthExpired]
  );

  useEffect(() => {
    if (!hasWorkspaceToken) return;
    if (activeTab === 'gmail' && emails === null) {
      void fetchTab('gmail', '');
    } else if (activeTab === 'drive' && driveFiles === null) {
      void fetchTab('drive', '');
    } else if (activeTab === 'calendar' && calendarEvents === null) {
      void fetchTab('calendar', '');
    }
  }, [activeTab, calendarEvents, driveFiles, emails, fetchTab, hasWorkspaceToken]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    void fetchTab(activeTab, searchInput);
  };

  const askAndClose = (prompt: string) => {
    onAskAiWithContext(prompt);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#02050E]/80 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="workspace-hub-title"
      data-testid="workspace-hub-modal"
    >
      <div className="w-full sm:max-w-2xl max-h-[90dvh] bg-[#0B152C] border border-[#D4AF37]/35 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#D4AF37]/16 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#13254B] border border-[#D4AF37]/35 flex items-center justify-center shrink-0">
              <Globe className="w-4 h-4 text-[#E5C158]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="workspace-hub-title"
                className="font-display text-base sm:text-lg font-semibold text-[#F4DE96] truncate"
              >
                Google Workspace
              </h2>
              <p className="text-[11px] text-[#94A3B8] truncate">
                {hasWorkspaceToken && userEmail
                  ? `Connected as ${userEmail}`
                  : 'Connect Gmail, Google Drive, Calendar & Sheets'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Google Workspace"
            className="min-h-[40px] min-w-[40px] rounded-xl text-[#CBD5E1] hover:text-white hover:bg-[#14274E] flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {!hasWorkspaceToken ? (
            <div
              className="rounded-2xl bg-[#060D1F] border border-[#D4AF37]/30 p-5 sm:p-6 text-center space-y-4"
              data-testid="workspace-signed-out-card"
            >
              <div className="flex items-center justify-center gap-2.5">
                <span className="w-10 h-10 rounded-xl bg-[#13254B] border border-[#D4AF37]/30 flex items-center justify-center">
                  <Mail className="w-4 h-4 text-[#E5C158]" aria-hidden="true" />
                </span>
                <span className="w-10 h-10 rounded-xl bg-[#13254B] border border-[#D4AF37]/30 flex items-center justify-center">
                  <FileSpreadsheet className="w-4 h-4 text-[#E5C158]" aria-hidden="true" />
                </span>
                <span className="w-10 h-10 rounded-xl bg-[#13254B] border border-[#D4AF37]/30 flex items-center justify-center">
                  <CalendarClock className="w-4 h-4 text-[#E5C158]" aria-hidden="true" />
                </span>
              </div>

              <div className="space-y-1.5 max-w-md mx-auto">
                <p className="text-sm font-semibold text-[#F4F6FA]">
                  Connect your Google Workspace
                </p>
                <p className="text-xs text-[#CBD5E1] leading-relaxed">
                  With your permission, MR SOLANKI AI can read your latest{' '}
                  <strong className="text-[#F4DE96]">Gmail</strong> emails, browse your{' '}
                  <strong className="text-[#F4DE96]">Google Drive</strong> files &amp;{' '}
                  <strong className="text-[#F4DE96]">Sheets</strong>, and check your{' '}
                  <strong className="text-[#F4DE96]">Google Calendar</strong> events live.
                </p>
                <p className="text-[11px] text-[#94A3B8]">
                  Access stays strictly in session memory — you can disconnect anytime.
                </p>
              </div>

              {authNotice && (
                <div
                  role="alert"
                  className="max-w-md mx-auto space-y-1.5 rounded-xl bg-rose-950/45 border border-rose-400/35 px-3 py-2.5 text-left text-xs text-rose-100"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" aria-hidden="true" />
                    <span>{authNotice}</span>
                  </div>
                  <p className="pl-6 text-[11px] text-rose-100/80 leading-snug">
                    If Google shows &quot;Access blocked&quot; or &quot;not verified&quot;, add this Gmail under Google Cloud Console → OAuth consent screen → Test users (or publish the consent screen).
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {inWebView ? (
                  <>
                    <a
                      href={`${chromeWorkspaceUrl}&open_browser=1`}
                      data-testid="workspace-open-chrome-btn"
                      className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm hover:brightness-105 transition"
                    >
                      <ExternalLink className="w-4 h-4" aria-hidden="true" />
                      <span>Open in Chrome</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        if (!chromeWorkspaceUrl) return;
                        void navigator.clipboard?.writeText(chromeWorkspaceUrl).catch(() => {});
                        setCopiedLink(true);
                        window.setTimeout(() => setCopiedLink(false), 2000);
                      }}
                      className="min-h-[44px] px-4 rounded-xl border border-[#24396B] text-xs font-medium text-[#CBD5E1] hover:text-[#F4DE96]"
                    >
                      {copiedLink ? 'Copied!' : 'Copy Chrome Link'}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={isSigningIn}
                    data-testid="workspace-google-signin-btn"
                    onClick={() => void onConnectGoogleWorkspace()}
                    className="min-h-[44px] px-5 rounded-xl bg-white text-[#1F2937] border border-[#CBD5E1] hover:bg-[#F8FAFC] text-sm font-semibold inline-flex items-center justify-center gap-2.5 shadow-sm disabled:opacity-60 transition-colors"
                  >
                    <GoogleSignInSvg />
                    <span>{isSigningIn ? 'Connecting...' : 'Sign in with Google'}</span>
                  </button>
                )}
              </div>

              {inWebView ? (
                <p className="text-[11px] text-[#F4DE96]/90 max-w-md mx-auto">
                  Google blocks sign-in popups inside the Android APK viewer. Tap <strong>Open in Chrome</strong> to connect Gmail, Drive, and Calendar securely.
                </p>
              ) : (
                <p className="text-[11px] text-[#94A3B8] max-w-md mx-auto">
                  Note: Until Google verifies the app, only emails listed in Google Cloud Console &quot;Test users&quot; can connect Gmail, Drive &amp; Calendar.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3.5" data-testid="workspace-connected-panel">
              {/* Connected status strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-950/30 border border-emerald-400/30 text-xs">
                <span className="inline-flex items-center gap-1.5 text-emerald-200 font-medium">
                  <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Live Google Workspace connected</span>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSheetsWorkspace();
                    }}
                    className="text-[11px] font-semibold text-[#F4DE96] hover:underline"
                  >
                    Open Sheets Editor
                  </button>
                  <button
                    type="button"
                    onClick={onDisconnect}
                    className="text-[11px] text-[#CBD5E1] hover:text-rose-300"
                  >
                    Disconnect
                  </button>
                </div>
              </div>

              {/* Tabs */}
              <div className="flex items-center gap-1.5" role="tablist" aria-label="Workspace services">
                {(
                  [
                    { id: 'gmail', label: 'Gmail', Icon: Mail },
                    { id: 'drive', label: 'Drive', Icon: FileSpreadsheet },
                    { id: 'calendar', label: 'Calendar', Icon: CalendarClock },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const selected = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => {
                        setActiveTab(id);
                        setSearchInput('');
                        setError(null);
                      }}
                      className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                        selected
                          ? 'bg-[#D4AF37] border-[#E5C158] text-[#060D1F]'
                          : 'bg-[#060D1F] border-[#1E325D] text-[#CBD5E1] hover:text-[#F4DE96]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => void fetchTab(activeTab, searchInput)}
                  aria-label="Refresh current Workspace tab"
                  className="ml-auto min-h-[38px] min-w-[38px] rounded-xl bg-[#060D1F] border border-[#1E325D] text-[#CBD5E1] hover:text-[#F4DE96] flex items-center justify-center disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                </button>
              </div>

              {/* Search bar (Gmail / Drive) */}
              {activeTab !== 'calendar' && (
                <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search
                      className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder={
                        activeTab === 'gmail' ? 'Search Gmail (e.g. invoice, Rahul)...' : 'Search Drive files...'
                      }
                      className="w-full min-h-[38px] pl-9 pr-3 rounded-xl bg-[#060D1F] border border-[#24396B] text-xs text-[#F4F6FA] placeholder-[#64748B] focus:outline-none focus:border-[#E5C158]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="min-h-[38px] px-3.5 rounded-xl bg-[#13254B] border border-[#D4AF37]/35 text-xs font-semibold text-[#F4DE96] hover:bg-[#193262]"
                  >
                    Search
                  </button>
                </form>
              )}

              {/* Quick Ask AI Chip */}
              <div className="flex flex-wrap gap-1.5">
                {activeTab === 'gmail' && (
                  <button
                    type="button"
                    onClick={() => askAndClose('Summarize my latest Gmail emails')}
                    className="min-h-[32px] px-3 rounded-lg bg-[#13254B] border border-[#D4AF37]/30 text-[11px] font-medium text-[#F4DE96] hover:bg-[#193262]"
                  >
                    Ask AI: Summarize latest emails
                  </button>
                )}
                {activeTab === 'drive' && (
                  <button
                    type="button"
                    onClick={() => askAndClose('List and summarize my recent Google Drive files')}
                    className="min-h-[32px] px-3 rounded-lg bg-[#13254B] border border-[#D4AF37]/30 text-[11px] font-medium text-[#F4DE96] hover:bg-[#193262]"
                  >
                    Ask AI: Summarize Drive files
                  </button>
                )}
                {activeTab === 'calendar' && (
                  <button
                    type="button"
                    onClick={() => askAndClose('What are my upcoming Google Calendar meetings and schedule?')}
                    className="min-h-[32px] px-3 rounded-lg bg-[#13254B] border border-[#D4AF37]/30 text-[11px] font-medium text-[#F4DE96] hover:bg-[#193262]"
                  >
                    Ask AI: Read upcoming schedule
                  </button>
                )}
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start justify-between gap-2 rounded-xl bg-rose-950/45 border border-rose-400/35 px-3 py-2.5 text-xs text-rose-100"
                >
                  <span className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" aria-hidden="true" />
                    <span>{error}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void fetchTab(activeTab, searchInput)}
                    className="text-xs font-semibold text-[#F4DE96] shrink-0"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* Loading Skeletons */}
              {isLoading && (
                <div className="space-y-2" aria-label="Loading Google Workspace data">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="h-14 rounded-xl bg-[#060D1F] border border-[#1E325D] animate-pulse"
                    />
                  ))}
                </div>
              )}

              {/* Gmail List */}
              {!isLoading && activeTab === 'gmail' && emails && (
                emails.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#94A3B8]">
                    No Gmail messages matched your search.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {emails.map((mail) => (
                      <a
                        key={mail.id}
                        href={mail.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block rounded-xl bg-[#060D1F] border border-[#1E325D] hover:border-[#D4AF37]/45 p-3 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold text-[#F4DE96] truncate">
                            {mail.subject}
                          </p>
                          <ExternalLink className="w-3.5 h-3.5 text-[#94A3B8] shrink-0 mt-0.5" aria-hidden="true" />
                        </div>
                        <p className="text-[11px] text-[#94A3B8] truncate mt-0.5">
                          {mail.from}
                        </p>
                        {mail.snippet && (
                          <p className="text-[11px] text-[#CBD5E1] line-clamp-2 mt-1">
                            {mail.snippet}
                          </p>
                        )}
                      </a>
                    ))}
                  </div>
                )
              )}

              {/* Drive List */}
              {!isLoading && activeTab === 'drive' && driveFiles && (
                driveFiles.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#94A3B8]">
                    No Google Drive files found.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {driveFiles.map((file) => {
                      const sizeLabel = formatDriveFileSize(file.sizeBytes);
                      return (
                        <a
                          key={file.id}
                          href={file.webViewLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-3 rounded-xl bg-[#060D1F] border border-[#1E325D] hover:border-[#D4AF37]/45 p-3 transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#F4DE96] truncate">
                              {file.name}
                            </p>
                            <p className="text-[11px] text-[#94A3B8] truncate mt-0.5 tabular-nums">
                              {getDriveTypeLabel(file.mimeType)}
                              {sizeLabel ? ` · ${sizeLabel}` : ''}
                              {file.modifiedTime ? ` · ${file.modifiedTime.slice(0, 10)}` : ''}
                            </p>
                          </div>
                          <ExternalLink className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" aria-hidden="true" />
                        </a>
                      );
                    })}
                  </div>
                )
              )}

              {/* Calendar List */}
              {!isLoading && activeTab === 'calendar' && calendarEvents && (
                calendarEvents.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#94A3B8]">
                    No upcoming events on your Google Calendar.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {calendarEvents.map((ev) => (
                      <a
                        key={ev.id}
                        href={ev.htmlLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-start justify-between gap-3 rounded-xl bg-[#060D1F] border border-[#1E325D] hover:border-[#D4AF37]/45 p-3 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#F4DE96] truncate">
                            {ev.summary}
                          </p>
                          <p className="text-[11px] text-[#CBD5E1] mt-0.5 tabular-nums">
                            {ev.startText}
                            {ev.location ? ` · ${ev.location}` : ''}
                          </p>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-[#94A3B8] shrink-0 mt-0.5" aria-hidden="true" />
                      </a>
                    ))}
                  </div>
                )
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
