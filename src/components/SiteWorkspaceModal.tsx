import { useState, type FormEvent } from 'react';
import {
  ExternalLink,
  Globe,
  Loader2,
  RefreshCw,
  Trash2,
  X,
} from './Icons';
import type { SavedSite, VoiceLanguage } from '../types/chat';
import type { ActiveSiteSummary, SitePageData } from '../utils/siteReader';

interface SiteWorkspaceModalProps {
  activeSite: ActiveSiteSummary | null;
  savedSites: SavedSite[];
  language: VoiceLanguage;
  onConnectSite: (site: SitePageData) => void;
  onSelectSavedSite: (site: SavedSite) => void;
  onDeleteSavedSite: (siteId: string) => void;
  onClearActiveSite: () => void;
  onRunQuickPrompt: (prompt: string) => void;
  onClose: () => void;
}

const QUICK_ACTIONS = [
  { label: 'Summary aapo', prompt: 'Aa site no short ane clear Gujarati summary aapo.' },
  { label: 'Main points kadho', prompt: 'Aa site na mukhya points list ma kadhi aapo.' },
  { label: 'Contact & Price', prompt: 'Aa site par contact details, address, email, phone ane price/fees hoy to kadhi aapo.' },
  { label: 'Gujarati ma samjavo', prompt: 'Aa site su che ane aama su mahiti che e saral Gujarati ma samjavo.' },
] as const;

export function SiteWorkspaceModal({
  activeSite,
  savedSites,
  language,
  onConnectSite,
  onSelectSavedSite,
  onDeleteSavedSite,
  onClearActiveSite,
  onRunQuickPrompt,
  onClose,
}: SiteWorkspaceModalProps) {
  const [urlInput, setUrlInput] = useState(activeSite?.url ?? '');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<SitePageData | null>(null);

  const fetchSite = async (targetUrl: string, refresh = false) => {
    const trimmed = targetUrl.trim();
    if (!trimmed) {
      setError(
        language === 'gu-IN'
          ? 'Pahila koi website ni link nakho.'
          : language === 'hi-IN'
            ? 'पहले किसी वेबसाइट का लिंक डालें।'
            : 'Please enter a website link first.'
      );
      return;
    }

    setError(null);
    setIsLoading(true);
    try {
      const response = await fetch('/api/site/fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed, refresh }),
      });
      let data: { site?: SitePageData; error?: string } = {};
      try {
        data = (await response.json()) as { site?: SitePageData; error?: string };
      } catch {
        data = {};
      }
      if (!response.ok || !data.site) {
        setError(data.error || 'Could not read that website right now.');
        return;
      }
      setPreview(data.site);
      setUrlInput(data.site.url);
      onConnectSite(data.site);
    } catch {
      setError('Connection failed while loading the website. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void fetchSite(urlInput, false);
  };

  const titleText =
    language === 'gu-IN'
      ? 'Website Workspace'
      : language === 'hi-IN'
        ? 'वेबसाइट वर्कस्पेस'
        : 'Website Workspace';

  const subtitleText =
    language === 'gu-IN'
      ? 'Link add kro ane site live open kri kam kro.'
      : language === 'hi-IN'
        ? 'लिंक जोड़ें और साइट लाइव खोलकर काम करें।'
        : 'Add any link to open and work live.';

  const previewTitle = preview?.title || activeSite?.title;
  const previewHost = preview?.hostname || activeSite?.hostname;
  const previewUrl = preview?.url || activeSite?.url;
  const previewWords = preview?.wordCount ?? activeSite?.wordCount;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#040916]/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="site-workspace-title"
      data-testid="site-workspace-modal"
    >
      <div className="w-full sm:max-w-lg max-h-[90dvh] rounded-t-3xl sm:rounded-3xl bg-[#0B152C] border border-[#D4AF37]/30 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#D4AF37]/16 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/35 flex items-center justify-center shrink-0">
              <Globe className="w-4 h-4 text-[#E5C158]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="site-workspace-title"
                className="text-base font-bold text-[#F4DE96] truncate"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {titleText}
              </h2>
              <p className="text-[11px] text-[#94A3B8] truncate">
                {subtitleText}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close website workspace"
            className="min-h-[44px] min-w-[44px] -mr-2 rounded-xl text-[#CBD5E1] hover:text-white hover:bg-[#14274E] flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          <form onSubmit={handleSubmit} className="space-y-3">
            <label
              htmlFor="site-url-input"
              className="block text-xs font-semibold text-[#E5C158] uppercase tracking-[0.06em]"
            >
              Website Link
            </label>
            <div className="flex items-stretch gap-2">
              <input
                id="site-url-input"
                type="text"
                inputMode="url"
                autoComplete="url"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="https://example.com"
                disabled={isLoading}
                className="flex-1 min-w-0 min-h-[46px] px-3.5 rounded-xl bg-[#060D1F] border border-[#24396B] text-sm text-[#F4F6FA] placeholder-[#64748B] focus:outline-none focus:border-[#E5C158] focus:ring-1 focus:ring-[#E5C158]"
              />
              <button
                type="submit"
                disabled={isLoading || !urlInput.trim()}
                className="min-h-[46px] px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-xs sm:text-sm font-bold hover:brightness-105 disabled:opacity-45 flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Reading...</span>
                  </>
                ) : (
                  <span>Connect Site</span>
                )}
              </button>
            </div>

            {error && (
              <p
                role="alert"
                className="text-xs text-rose-200 bg-rose-950/40 border border-rose-400/35 rounded-xl px-3 py-2.5"
              >
                {error}
              </p>
            )}
          </form>

          {/* Active / Preview Card */}
          {previewUrl && previewHost && (
            <div className="rounded-2xl bg-[#060D1F] border border-[#D4AF37]/30 p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-emerald-300 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                    Connected
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[#F4DE96] line-clamp-2">
                    {previewTitle || previewHost}
                  </p>
                  <p className="mt-0.5 text-xs text-[#94A3B8] truncate">
                    {previewHost}
                    {typeof previewWords === 'number' && previewWords > 0
                      ? ` · ${previewWords.toLocaleString()} words`
                      : ''}
                    {preview && preview.links.length > 0
                      ? ` · ${preview.links.length} links`
                      : ''}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void fetchSite(previewUrl, true)}
                    disabled={isLoading}
                    aria-label="Refresh connected site"
                    className="min-h-[40px] min-w-[40px] rounded-xl text-[#CBD5E1] hover:text-[#F4DE96] hover:bg-[#14274E] flex items-center justify-center"
                  >
                    <RefreshCw
                      className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                  {/^https?:\/\//i.test(previewUrl) && (
                    <a
                      href={previewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Open website in new tab"
                      className="min-h-[40px] min-w-[40px] rounded-xl text-[#CBD5E1] hover:text-[#F4DE96] hover:bg-[#14274E] flex items-center justify-center"
                    >
                      <ExternalLink className="w-4 h-4" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>

              {preview?.description && (
                <p className="text-xs text-[#CBD5E1] leading-relaxed line-clamp-3">
                  {preview.description}
                </p>
              )}

              <div className="pt-1">
                <p className="text-[11px] font-medium text-[#94A3B8] mb-2">
                  Quick actions on this site:
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {QUICK_ACTIONS.map((action) => (
                    <button
                      key={action.label}
                      type="button"
                      onClick={() => {
                        onRunQuickPrompt(action.prompt);
                        onClose();
                      }}
                      className="min-h-[42px] px-3 rounded-xl bg-[#0F1E3C] border border-[#1E325D] hover:border-[#D4AF37]/50 text-xs font-medium text-[#E2E8F0] hover:text-[#F4DE96] text-left transition-colors"
                    >
                      {action.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setPreview(null);
                  setUrlInput('');
                  onClearActiveSite();
                }}
                className="w-full min-h-[38px] rounded-xl border border-[#1E325D] text-xs font-medium text-[#94A3B8] hover:text-rose-200 hover:border-rose-400/35 transition-colors"
              >
                Disconnect Site
              </button>
            </div>
          )}

          {/* Saved Sites */}
          {savedSites.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#E5C158] uppercase tracking-[0.06em]">
                Saved Sites
              </p>
              <div className="space-y-2">
                {savedSites.map((site) => {
                  const isCurrent = activeSite?.url === site.url;
                  return (
                    <div
                      key={site.id}
                      className={`flex items-center gap-2 p-2.5 rounded-xl border ${
                        isCurrent
                          ? 'bg-[#13254B] border-[#E5C158]/55'
                          : 'bg-[#060D1F] border-[#1E325D]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectSavedSite(site);
                          setUrlInput(site.url);
                          void fetchSite(site.url, false);
                        }}
                        className="flex-1 min-w-0 text-left min-h-[40px] flex flex-col justify-center"
                      >
                        <span className="text-xs font-semibold text-[#F4F6FA] truncate">
                          {site.title || site.hostname}
                        </span>
                        <span className="text-[11px] text-[#94A3B8] truncate">
                          {site.hostname}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteSavedSite(site.id)}
                        aria-label={`Remove ${site.hostname}`}
                        className="min-h-[40px] min-w-[40px] rounded-lg text-[#94A3B8] hover:text-rose-300 hover:bg-rose-950/30 flex items-center justify-center shrink-0"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Clear Privacy Note */}
          <p className="text-[11px] text-[#94A3B8] leading-relaxed">
            Public website pages are read safely in plain text. Any login password, OTP, or payment step always stays directly with you on the open site.
          </p>
        </div>
      </div>
    </div>
  );
}
