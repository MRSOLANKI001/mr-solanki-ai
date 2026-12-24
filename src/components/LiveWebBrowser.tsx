import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Mail,
  Phone,
  RefreshCw,
  Search,
  SendHorizontal,
  X,
  Zap,
} from './Icons';
import {
  buildSiteSearchUrl,
  type SiteActionStep,
  type SitePageData,
} from '../utils/siteReader';
import type { SiteFormDraft } from '../utils/siteAgent';

interface LiveWebBrowserProps {
  page: SitePageData | null;
  actionLog: SiteActionStep[];
  canGoBack: boolean;
  canGoForward: boolean;
  isLoading: boolean;
  isAgentWorking?: boolean;
  agentStatus?: string | null;
  agentReply?: string | null;
  formDraft?: SiteFormDraft | null;
  error: string | null;
  onNavigate: (url: string, refresh?: boolean) => void;
  onBack: () => void;
  onForward: () => void;
  onAskAi: (prompt: string) => void;
  onPasteContent?: (text: string) => void;
  onClearFormDraft?: () => void;
  onClose: () => void;
}

export function LiveWebBrowser({
  page,
  actionLog,
  canGoBack,
  canGoForward,
  isLoading,
  isAgentWorking = false,
  agentStatus = null,
  agentReply = null,
  formDraft = null,
  error,
  onNavigate,
  onBack,
  onForward,
  onAskAi,
  onPasteContent,
  onClearFormDraft,
  onClose,
}: LiveWebBrowserProps) {
  const [viewMode, setViewMode] = useState<'interactive' | 'frame'>('interactive');
  const [addressText, setAddressText] = useState(page?.url ?? '');
  const [siteSearchText, setSiteSearchText] = useState('');
  const [aiCommandText, setAiCommandText] = useState('');
  const [imageHidden, setImageHidden] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [isPasteOpen, setIsPasteOpen] = useState(false);
  const [pasteInput, setPasteInput] = useState('');
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setAddressText(page?.url ?? '');
    setImageHidden(false);
    setIsPasteOpen(false);
  }, [page?.url]);

  useEffect(() => {
    if (isAgentWorking || agentReply || formDraft) {
      setViewMode('interactive');
      scrollBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [isAgentWorking, agentReply, formDraft]);

  const handleCopyDraftValue = async (fieldName: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(fieldName);
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === fieldName ? null : prev));
      }, 1600);
    } catch {
      // Clipboard may be unavailable inside restricted browsers
    }
  };

  const handleAddressSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = addressText.trim();
    if (!trimmed) return;
    onNavigate(trimmed, false);
  };

  const handleSiteSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!page || !siteSearchText.trim()) return;
    const searchUrl = buildSiteSearchUrl(page.searchForm, siteSearchText, page.url);
    if (searchUrl) {
      setSiteSearchText('');
      onNavigate(searchUrl, false);
    } else {
      onAskAi(`Aa site par "${siteSearchText.trim()}" search kro, top result kholo ane details aapo.`);
      setSiteSearchText('');
    }
  };

  const handleAskSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = aiCommandText.trim();
    if (!trimmed) return;
    setAiCommandText('');
    onAskAi(trimmed);
  };

  const safeExternalUrl = page && /^https?:\/\//i.test(page.url) ? page.url : null;
  const canSearchDirectly = Boolean(
    page && (page.searchForm || buildSiteSearchUrl(undefined, 'test', page.url))
  );

  return (
    <section
      aria-label="Live Website Browser"
      data-testid="live-web-browser"
      className="fixed inset-0 z-40 lg:static lg:z-auto w-full lg:w-[42%] lg:min-w-[360px] lg:max-w-[520px] shrink-0 h-dvh lg:h-full bg-[#060D1F] lg:border-l lg:border-[#D4AF37]/20 flex flex-col overflow-hidden"
    >
      {/* Top Browser Chrome */}
      <div className="px-2.5 sm:px-3 py-2 bg-[#0B152C] border-b border-[#D4AF37]/20 flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onBack}
          disabled={!canGoBack || isLoading}
          aria-label="Go back"
          className="min-h-[38px] min-w-[38px] rounded-xl text-[#CBD5E1] hover:text-[#F4DE96] hover:bg-[#14274E] disabled:opacity-35 flex items-center justify-center shrink-0"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onForward}
          disabled={!canGoForward || isLoading}
          aria-label="Go forward"
          className="min-h-[38px] min-w-[38px] rounded-xl text-[#CBD5E1] hover:text-[#F4DE96] hover:bg-[#14274E] disabled:opacity-35 flex items-center justify-center shrink-0"
        >
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>

        <form onSubmit={handleAddressSubmit} className="flex-1 min-w-0">
          <label htmlFor="live-browser-url" className="sr-only">
            Website address bar
          </label>
          <div className="flex items-center gap-1.5 px-2.5 min-h-[38px] rounded-xl bg-[#060D1F] border border-[#24396B] focus-within:border-[#E5C158]">
            <Globe className="w-3.5 h-3.5 text-[#E5C158] shrink-0" aria-hidden="true" />
            <input
              id="live-browser-url"
              type="text"
              inputMode="url"
              value={addressText}
              onChange={(e) => setAddressText(e.target.value)}
              placeholder="Enter website link..."
              className="w-full min-w-0 bg-transparent text-xs text-[#F4F6FA] placeholder-[#64748B] focus:outline-none"
            />
          </div>
        </form>

        <button
          type="button"
          onClick={() => page && onNavigate(page.url, true)}
          disabled={!page || isLoading}
          aria-label="Refresh page"
          className="min-h-[38px] min-w-[38px] rounded-xl text-[#CBD5E1] hover:text-[#F4DE96] hover:bg-[#14274E] disabled:opacity-35 flex items-center justify-center shrink-0"
        >
          <RefreshCw
            className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
        </button>

        {safeExternalUrl && (
          <a
            href={safeExternalUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open directly in browser"
            className="min-h-[38px] min-w-[38px] rounded-xl text-[#E5C158] hover:bg-[#14274E] flex items-center justify-center shrink-0"
          >
            <ExternalLink className="w-4 h-4" aria-hidden="true" />
          </a>
        )}

        <button
          type="button"
          onClick={onClose}
          aria-label="Close live web browser"
          className="min-h-[38px] min-w-[38px] rounded-xl text-[#94A3B8] hover:text-white hover:bg-[#14274E] flex items-center justify-center shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Mode Switcher Bar */}
      <div className="px-3 py-1.5 bg-[#081126] border-b border-[#1E325D] flex items-center justify-between gap-2 shrink-0">
        <div
          role="tablist"
          aria-label="Website view mode"
          className="inline-flex items-center p-0.5 rounded-lg bg-[#060D1F] border border-[#1E325D]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'interactive'}
            onClick={() => setViewMode('interactive')}
            className={`min-h-[30px] px-3 rounded-md text-[11px] font-semibold transition-colors ${
              viewMode === 'interactive'
                ? 'bg-[#D4AF37] text-[#060D1F]'
                : 'text-[#94A3B8] hover:text-[#F4DE96]'
            }`}
          >
            Interactive
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'frame'}
            onClick={() => setViewMode('frame')}
            className={`min-h-[30px] px-3 rounded-md text-[11px] font-semibold transition-colors ${
              viewMode === 'frame'
                ? 'bg-[#D4AF37] text-[#060D1F]'
                : 'text-[#94A3B8] hover:text-[#F4DE96]'
            }`}
          >
            Live Frame
          </button>
        </div>

        <span className="text-[11px] text-emerald-300 font-medium inline-flex items-center gap-1.5 truncate">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
          <span className="truncate">{page?.hostname || 'Ready'}</span>
        </span>
      </div>

      {/* Always-visible pinned AI Working Progress Banner */}
      {isAgentWorking && (
        <div
          data-testid="agent-working-banner"
          className="px-3.5 py-2.5 bg-gradient-to-r from-[#172547] to-[#111D3B] border-b border-[#E5C158]/45 flex items-center gap-2.5 text-xs text-[#F4DE96] shrink-0"
        >
          <Loader2 className="w-4 h-4 animate-spin text-[#E5C158] shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-[#F4DE96] leading-tight">
              AI is working on this site...
            </p>
            {agentStatus && (
              <p className="text-[11px] text-[#CBD5E1] truncate mt-0.5">{agentStatus}</p>
            )}
          </div>
        </div>
      )}

      {/* Main Content Body */}
      <div ref={scrollBodyRef} className="flex-1 min-h-0 overflow-y-auto bg-[#060D1F]">
        {isLoading && (
          <div className="p-6 flex items-center justify-center gap-2.5 text-sm text-[#F4DE96]">
            <Loader2 className="w-4 h-4 animate-spin text-[#E5C158]" aria-hidden="true" />
            <span>Opening live page...</span>
          </div>
        )}

        {error && !isLoading && (
          <div className="m-4 p-3.5 rounded-xl bg-rose-950/40 border border-rose-400/35 text-xs text-rose-100 space-y-2">
            <p>{error}</p>
            {safeExternalUrl && (
              <a
                href={safeExternalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D4AF37] text-[#060D1F] font-semibold"
              >
                <span>Open Directly in Browser</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        )}

        {viewMode === 'frame' && safeExternalUrl ? (
          <div className="h-full flex flex-col">
            <div className="px-3 py-2 bg-[#0C1730] border-b border-[#1E325D] flex items-center justify-between gap-2 text-[11px] text-[#CBD5E1] shrink-0">
              <span className="truncate">
                {page?.blocksFrames
                  ? `${page.hostname} blocks frames — tap Open Tab or Paste Data.`
                  : 'Blank? This site blocks frames — use Interactive or Open Tab.'}
              </span>
              <a
                href={safeExternalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#F4DE96] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 hover:underline"
              >
                <span>Open Tab</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            </div>
            <iframe
              key={safeExternalUrl}
              src={safeExternalUrl}
              title={page?.title || 'Live Website Preview'}
              sandbox="allow-scripts allow-forms allow-popups"
              referrerPolicy="no-referrer"
              className="flex-1 w-full bg-white border-0 min-h-[380px]"
            />
          </div>
        ) : page ? (
          <div className="p-4 space-y-4">
            {/* Live AI Action Trace */}
            {actionLog.length > 0 && (
              <div
                data-testid="site-action-log"
                className="flex flex-wrap items-center gap-1.5 text-[11px]"
              >
                {actionLog.map((step, idx) => {
                  const inner = (
                    <>
                      <span className="uppercase text-[10px] font-bold text-[#E5C158] shrink-0">
                        {step.action}
                      </span>
                      <span className="text-[#CBD5E1] truncate max-w-[160px]">
                        {step.label}
                      </span>
                    </>
                  );
                  return step.url ? (
                    <button
                      key={`${step.action}-${idx}`}
                      type="button"
                      onClick={() => onNavigate(step.url!, false)}
                      title={step.detail || step.url}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0D1A37] border border-[#D4AF37]/30 hover:border-[#E5C158] text-[#F4DE96] max-w-full transition-colors"
                    >
                      {inner}
                    </button>
                  ) : (
                    <span
                      key={`${step.action}-${idx}`}
                      title={step.detail}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0D1A37] border border-[#D4AF37]/30 text-[#F4DE96] max-w-full"
                    >
                      {inner}
                    </span>
                  );
                })}
              </div>
            )}

            {/* Latest AI Work Result directly inside Live Browser */}
            {agentReply && !isAgentWorking && (
              <div
                data-testid="browser-agent-reply"
                className="p-3.5 rounded-2xl bg-[#0D1A37] border border-[#D4AF37]/35 space-y-1.5"
              >
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#E5C158]">
                  <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>AI Work Done</span>
                </div>
                <div className="text-xs text-[#F1F5F9] leading-relaxed whitespace-pre-wrap break-words max-h-[220px] overflow-y-auto pr-1">
                  {agentReply
                    .replace(/\*\*/g, '')
                    .replace(/^#{1,6}\s*/gm, '')
                    .replace(/^-{3,}\s*$/gm, '')
                    .replace(/^>\s?/gm, '')
                    .replace(/^\*\s+/gm, '• ')
                    .replace(/`/g, '')
                    .replace(/\n{3,}/g, '\n\n')
                    .trim()}
                </div>
              </div>
            )}

            {/* Safe AI-Prepared Form Draft Card */}
            {formDraft && formDraft.fields.length > 0 && (
              <div
                data-testid="browser-form-draft"
                className="p-3.5 rounded-2xl bg-[#101F3F] border border-[#E5C158]/45 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#F4DE96]">
                    Prepared Form Draft
                  </p>
                  {onClearFormDraft && (
                    <button
                      type="button"
                      onClick={onClearFormDraft}
                      aria-label="Clear form draft"
                      className="p-1 rounded-lg text-[#94A3B8] hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
                <div className="space-y-1.5">
                  {formDraft.fields.map((field) => (
                    <div
                      key={field.name}
                      className="px-2.5 py-2 rounded-xl bg-[#060D1F] border border-[#24396B] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] uppercase tracking-wide text-[#94A3B8]">
                          {field.label}
                        </p>
                        <p className="text-xs text-[#F4F6FA] break-words">{field.value}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyDraftValue(field.name, field.value)}
                        aria-label={`Copy ${field.label}`}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#14274E] border border-[#D4AF37]/30 text-[11px] text-[#F4DE96] inline-flex items-center gap-1 shrink-0 hover:bg-[#1B3363]"
                      >
                        {copiedField === field.name ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-[#CBD5E1] leading-snug">{formDraft.note}</p>
              </div>
            )}

            {/* Clean Notice when Site Blocks Direct Reading / Uses Login-Protected JS Shell */}
            {page.isFallback && page.fallbackNote && (
              <div
                data-testid="browser-fallback-notice"
                className="p-3.5 rounded-xl bg-[#1A2644] border border-[#E5C158]/40 text-xs text-[#F4DE96] space-y-2.5"
              >
                <p className="leading-relaxed">{page.fallbackNote}</p>
                <div className="flex flex-wrap items-center gap-2">
                  {safeExternalUrl && (
                    <a
                      href={safeExternalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D4AF37] text-[#060D1F] font-semibold"
                    >
                      <span>Open Directly</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  )}
                  {onPasteContent && (
                    <button
                      type="button"
                      data-testid="open-paste-data-btn"
                      onClick={() => setIsPasteOpen((prev) => !prev)}
                      className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B152C] border border-[#E5C158]/45 text-[#F4DE96] font-semibold hover:bg-[#14274E]"
                    >
                      <span>{isPasteOpen ? 'Hide Paste Box' : 'Paste Data'}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* User-Pasted Live Screen Data Confirmation */}
            {page.isUserPasted && (
              <div
                data-testid="browser-pasted-badge"
                className="px-3 py-2 rounded-xl bg-emerald-950/35 border border-emerald-400/35 text-[11px] text-emerald-200 flex items-center justify-between gap-2"
              >
                <span>
                  Working on your pasted data ({page.wordCount.toLocaleString()} words)
                </span>
                {onPasteContent && (
                  <button
                    type="button"
                    onClick={() => setIsPasteOpen(true)}
                    className="text-[#F4DE96] font-semibold hover:underline shrink-0"
                  >
                    Update
                  </button>
                )}
              </div>
            )}

            {/* Paste Screen / Report Data Box for Private Login Software */}
            {isPasteOpen && onPasteContent && (
              <form
                data-testid="browser-paste-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const trimmed = pasteInput.trim();
                  if (!trimmed) return;
                  onPasteContent(trimmed);
                  setPasteInput('');
                  setIsPasteOpen(false);
                  scrollBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="p-3.5 rounded-2xl bg-[#0D1A37] border border-[#E5C158]/45 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#F4DE96]">
                    Paste Screen / Report Data
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsPasteOpen(false)}
                    aria-label="Close paste data box"
                    className="p-1 rounded-lg text-[#94A3B8] hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
                <textarea
                  value={pasteInput}
                  onChange={(e) => setPasteInput(e.target.value)}
                  rows={5}
                  placeholder={`Copy any report, bill, customer list, or table from ${page.hostname} and paste it here (never paste passwords or OTPs)...`}
                  className="w-full rounded-xl bg-[#060D1F] border border-[#24396B] px-3 py-2 text-xs text-[#F4F6FA] placeholder-[#7B8CA8] focus:outline-none focus:border-[#E5C158] resize-y"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] text-[#94A3B8]">
                    Stays in your session for AI commands
                  </span>
                  <button
                    type="submit"
                    disabled={!pasteInput.trim()}
                    className="min-h-[36px] px-3.5 rounded-lg bg-[#D4AF37] text-[#060D1F] text-xs font-bold disabled:opacity-40"
                  >
                    Use With AI
                  </button>
                </div>
              </form>
            )}

            {/* Page Hero Card */}
            <div className="rounded-2xl bg-[#0B152C] border border-[#1E325D] overflow-hidden">
              {page.imageUrl && !imageHidden && /^https?:\/\//i.test(page.imageUrl) && (
                <img
                  src={page.imageUrl}
                  alt={page.title}
                  referrerPolicy="no-referrer"
                  onError={() => setImageHidden(true)}
                  className="w-full max-h-44 object-cover bg-[#060D1F]"
                />
              )}
              <div className="p-4 space-y-1.5">
                <h3 className="text-base font-bold text-[#F4DE96] leading-snug">
                  {page.title}
                </h3>
                <p className="text-[11px] text-[#94A3B8]">
                  {page.hostname} · {page.wordCount.toLocaleString()} words
                  {page.links.length > 0 ? ` · ${page.links.length} links` : ''}
                </p>
                {page.description && page.description !== page.fallbackNote && (
                  <p className="text-xs text-[#CBD5E1] leading-relaxed pt-1">
                    {page.description}
                  </p>
                )}
              </div>
            </div>

            {/* On-Site Search Bar */}
            {canSearchDirectly && (
              <form onSubmit={handleSiteSearchSubmit} className="flex items-center gap-2">
                <div className="flex-1 min-w-0 flex items-center gap-2 px-3 min-h-[42px] rounded-xl bg-[#0C1730] border border-[#24396B] focus-within:border-[#E5C158]">
                  <Search className="w-4 h-4 text-[#E5C158] shrink-0" aria-hidden="true" />
                  <input
                    type="text"
                    value={siteSearchText}
                    onChange={(e) => setSiteSearchText(e.target.value)}
                    placeholder={
                      page.searchForm?.placeholder || `Search inside ${page.hostname}...`
                    }
                    className="w-full min-w-0 bg-transparent text-xs text-[#F4F6FA] placeholder-[#7B8CA8] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!siteSearchText.trim() || isLoading}
                  className="min-h-[42px] px-3.5 rounded-xl bg-[#D4AF37] text-[#060D1F] text-xs font-bold hover:brightness-105 disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  Search
                </button>
              </form>
            )}

            {/* Direct Contact Chips */}
            {(page.contacts.phones.length > 0 || page.contacts.emails.length > 0) && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#E5C158]">
                  Contacts Found
                </p>
                <div className="flex flex-wrap gap-2">
                  {page.contacts.phones.map((phone) => (
                    <a
                      key={phone}
                      href={`tel:${phone.replace(/[^\d+]/g, '')}`}
                      className="min-h-[36px] px-3 rounded-xl bg-[#0D1A37] border border-[#D4AF37]/30 text-xs text-[#F4DE96] inline-flex items-center gap-1.5 hover:bg-[#14274E]"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#E5C158]" aria-hidden="true" />
                      <span>{phone}</span>
                    </a>
                  ))}
                  {page.contacts.emails.map((email) => (
                    <a
                      key={email}
                      href={`mailto:${encodeURIComponent(email)}`}
                      className="min-h-[36px] px-3 rounded-xl bg-[#0D1A37] border border-[#D4AF37]/30 text-xs text-[#F4DE96] inline-flex items-center gap-1.5 hover:bg-[#14274E] max-w-full"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#E5C158] shrink-0" aria-hidden="true" />
                      <span className="truncate">{email}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Clickable Navigation Links */}
            {page.links.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#E5C158]">
                  Tap Any Link to Open
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {page.links.slice(0, 18).map((link) => (
                    <button
                      key={link.url}
                      type="button"
                      onClick={() => onNavigate(link.url, false)}
                      className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#0C1730] border border-[#1E325D] hover:border-[#D4AF37]/50 text-xs text-[#E2E8F0] hover:text-[#F4DE96] text-left max-w-full truncate transition-colors"
                    >
                      {link.text}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Detected Form Fields */}
            {page.formFields.length > 0 && (
              <div className="p-3 rounded-xl bg-[#0B152C] border border-[#1E325D] space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#E5C158]">
                  Form Fields on Page
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {page.formFields.slice(0, 8).map((field, idx) => (
                    <span
                      key={`${field.name}-${idx}`}
                      className="px-2 py-0.5 rounded-md bg-[#060D1F] border border-[#24396B] text-[11px] text-[#CBD5E1]"
                    >
                      {field.label}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Clean Live Page Text */}
            {page.textContent && (
              <div className="p-4 rounded-2xl bg-[#0B152C] border border-[#1E325D] space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#E5C158]">
                  Live Page Content
                </p>
                <div className="text-xs text-[#CBD5E1] leading-relaxed whitespace-pre-wrap break-words max-h-[380px] overflow-y-auto pr-1">
                  {page.textContent.slice(0, 6000)}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="h-full p-6 flex flex-col items-center justify-center text-center gap-2 text-[#94A3B8]">
            <Globe className="w-8 h-8 text-[#D4AF37]/60" aria-hidden="true" />
            <p className="text-sm text-[#E2E8F0]">No website open yet</p>
            <p className="text-xs max-w-xs">
              Enter any link above to open and work directly on the live page.
            </p>
          </div>
        )}
      </div>

      {/* Bottom Work-on-Site AI Command Bar */}
      <div className="px-3 pt-2 pb-[max(0.65rem,env(safe-area-inset-bottom))] bg-[#081126] border-t border-[#D4AF37]/20 space-y-2 shrink-0">
        {page && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {[
              {
                label: 'Read & Summary',
                prompt: 'Aa site par jaao, mukhya section vachho ane short Gujarati summary aapo.',
              },
              {
                label: 'Contacts & Prices',
                prompt: 'Aa site na contact/about/price page open kri ne phone, email ane prices kadho.',
              },
              {
                label: 'Top Points',
                prompt: 'Aa open page na top important points ane links list ma aapo.',
              },
              ...(page.formFields.length > 0
                ? [
                    {
                      label: 'Check Form',
                      prompt:
                        'Aa page par kay form fields che e check kro ane mane pucho hu shu bharu.',
                    },
                  ]
                : []),
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                disabled={isAgentWorking}
                onClick={() => onAskAi(chip.prompt)}
                className="min-h-[32px] px-2.5 rounded-lg bg-[#0D1A37] border border-[#1E325D] hover:border-[#D4AF37]/45 disabled:opacity-45 text-[11px] font-medium text-[#F4DE96] whitespace-nowrap shrink-0"
              >
                {chip.label}
              </button>
            ))}
            {onPasteContent && (
              <button
                type="button"
                disabled={isAgentWorking}
                onClick={() => {
                  setViewMode('interactive');
                  setIsPasteOpen((prev) => !prev);
                  scrollBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="min-h-[32px] px-2.5 rounded-lg bg-[#152445] border border-[#E5C158]/40 hover:border-[#E5C158] disabled:opacity-45 text-[11px] font-semibold text-[#F4DE96] whitespace-nowrap shrink-0"
              >
                Paste Data
              </button>
            )}
          </div>
        )}

        <form onSubmit={handleAskSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={aiCommandText}
            onChange={(e) => setAiCommandText(e.target.value)}
            disabled={isAgentWorking}
            placeholder="Tell AI what to do on this site..."
            className="flex-1 min-w-0 min-h-[42px] px-3 rounded-xl bg-[#0C1730] border border-[#24396B] text-xs text-[#F4F6FA] placeholder-[#7B8CA8] focus:outline-none focus:border-[#E5C158] disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!aiCommandText.trim() || isAgentWorking}
            aria-label="Send site command to AI"
            className="min-h-[42px] min-w-[42px] rounded-xl bg-gradient-to-br from-[#D4AF37] to-[#E5C158] text-[#060D1F] disabled:opacity-40 flex items-center justify-center shrink-0"
          >
            {isAgentWorking ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <SendHorizontal className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </form>
      </div>
    </section>
  );
}
