import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, ExternalLink, Share, Smartphone, X } from './Icons';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { BrandLogo } from './BrandLogo';
import type { VoiceLanguage } from '../types/chat';
import type { FestivalTheme } from '../utils/festivalTheme';
import {
  APK_RELEASE_DOWNLOAD_URL,
  APK_RELEASES_PAGE_URL,
  buildApkSharePageUrl,
  getApkInstallGuide,
} from '../utils/apkDistribution';

interface PWAInstallButtonProps {
  appName: string;
  customLogo: string | null;
  language?: VoiceLanguage;
  festivalTheme?: FestivalTheme;
  variant?: 'header' | 'subtle';
}

export function PWAInstallButton({
  appName,
  customLogo,
  language = 'gu-IN',
  festivalTheme,
  variant = 'header',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [activeTab, setActiveTab] = useState<'pwa' | 'apk'>('pwa');
  const [copiedKey, setCopiedKey] = useState<'pwa' | 'apk' | 'guide' | null>(null);

  const apkGuide = getApkInstallGuide(language);

  // Auto-open the install sheet when user launches via /?install=1 or /?apk=1
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('apk') === '1') {
      setActiveTab('apk');
      setShowGuide(true);
    } else if (params.get('install') === '1' && !isInstalled) {
      setActiveTab('pwa');
      setShowGuide(true);
    }
  }, [isInstalled]);

  // Suppress header install affordance when already running in installed standalone mode
  if (isInstalled && !showGuide) {
    return null;
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const directInstallUrl = origin ? `${origin}/?install=1` : '/?install=1';
  const apkSharePageUrl = origin ? buildApkSharePageUrl(origin) : '/?apk=1';

  const handleClick = () => {
    setActiveTab(isIOS ? 'pwa' : 'apk');
    setShowGuide(true);
  };

  const handleCopy = async (key: 'pwa' | 'apk' | 'guide', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2200);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <>
      {!isInstalled && (
        variant === 'header' ? (
          <button
            type="button"
            data-testid="header-install-btn"
            onClick={handleClick}
            aria-label={`Install ${appName} or download Android APK`}
            className="min-h-[44px] min-w-[44px] sm:px-3.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] font-semibold text-xs flex items-center justify-center gap-1.5 transition-all duration-150 hover:brightness-105 active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4DE96]"
          >
            <Download className="w-4 h-4 stroke-[2.25]" aria-hidden="true" />
            <span className="hidden sm:inline">Install App</span>
          </button>
        ) : (
          <button
            type="button"
            data-testid="pin-install-btn"
            onClick={handleClick}
            aria-label={`Install ${appName} or download Android APK`}
            className="mt-5 min-h-[44px] px-4 py-2 rounded-xl border border-[#D4AF37]/40 bg-[#0B152C]/90 text-xs font-semibold text-[#F4DE96] hover:bg-[#122244] hover:border-[#E5C158] flex items-center justify-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
          >
            <Download className="w-4 h-4 text-[#E5C158]" aria-hidden="true" />
            <span>Install App / Android APK</span>
          </button>
        )
      )}

      {showGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#020611]/82 backdrop-blur-xs sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-guide-title"
          >
            <div className="w-full sm:max-w-lg max-h-[90dvh] bg-[var(--fest-surface)] border border-[var(--fest-accent)]/45 rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden text-left flex flex-col">
              <div className="sm:hidden pt-3 pb-1 flex justify-center shrink-0">
                <div className="w-10 h-1.5 rounded-full bg-[#24396B]" aria-hidden="true" />
              </div>

              {/* Modal Header */}
              <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <BrandLogo
                    customLogo={customLogo}
                    appName={appName}
                    festivalTheme={festivalTheme}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <h2
                      id="pwa-install-guide-title"
                      className="text-base font-bold tracking-[0.06em] festive-accent-text truncate"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      Install {appName}
                    </h2>
                    <p className="text-[11px] text-[#94A3B8] truncate">
                      {activeTab === 'apk'
                        ? apkGuide.headline
                        : 'Home Screen par full-screen app install karo'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close install instructions"
                  className="min-h-[44px] min-w-[44px] -mr-2 rounded-xl text-[#94A3B8] hover:text-[#F4F6FA] hover:bg-white/10 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              {/* Mode Switcher Tabs: Android APK | Home Screen App */}
              <div className="px-5 pt-4 shrink-0">
                <div
                  className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--fest-bg)] border border-white/10"
                  role="tablist"
                  aria-label="Install options"
                >
                  <button
                    type="button"
                    role="tab"
                    data-testid="install-tab-apk"
                    aria-selected={activeTab === 'apk'}
                    onClick={() => setActiveTab('apk')}
                    className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      activeTab === 'apk'
                        ? 'bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F]'
                        : 'text-[#CBD5E1] hover:text-[#F4DE96]'
                    }`}
                  >
                    {apkGuide.tabApk}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    data-testid="install-tab-pwa"
                    aria-selected={activeTab === 'pwa'}
                    onClick={() => setActiveTab('pwa')}
                    className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      activeTab === 'pwa'
                        ? 'bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F]'
                        : 'text-[#CBD5E1] hover:text-[#F4DE96]'
                    }`}
                  >
                    {apkGuide.tabPwa}
                  </button>
                </div>
              </div>

              {/* Scrollable Body */}
              <div className="p-5 space-y-4 text-sm text-[#CBD5E1] overflow-y-auto flex-1">
                {activeTab === 'apk' ? (
                  <div className="space-y-4" data-testid="apk-install-panel">
                    <p className="text-xs sm:text-sm leading-relaxed text-[#E2E8F0]">
                      {apkGuide.subline}
                    </p>

                    <a
                      href={APK_RELEASE_DOWNLOAD_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid="apk-download-link"
                      className="w-full min-h-[48px] px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-sm font-bold hover:brightness-105 flex items-center justify-center gap-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4DE96]"
                    >
                      <Download className="w-4 h-4 stroke-[2.25]" aria-hidden="true" />
                      <span>{apkGuide.downloadBtn}</span>
                    </a>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopy('apk', APK_RELEASE_DOWNLOAD_URL)}
                        className="min-h-[42px] px-3 rounded-xl border border-white/15 bg-[var(--fest-bg)] text-xs font-semibold text-[#F4DE96] hover:bg-white/5 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        {copiedKey === 'apk' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                            <span>{apkGuide.copiedLabel}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-[#E5C158]" aria-hidden="true" />
                            <span>{apkGuide.copyApkLinkBtn}</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleCopy('guide', apkSharePageUrl)}
                        className="min-h-[42px] px-3 rounded-xl border border-white/15 bg-[var(--fest-bg)] text-xs font-semibold text-[#CBD5E1] hover:text-[#F4DE96] hover:bg-white/5 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        {copiedKey === 'guide' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                            <span>{apkGuide.copiedLabel}</span>
                          </>
                        ) : (
                          <>
                            <Share className="w-3.5 h-3.5 text-[#E5C158]" aria-hidden="true" />
                            <span>{apkGuide.copyGuideLinkBtn}</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="rounded-2xl bg-[var(--fest-bg)] border border-white/10 p-4 space-y-3">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#F4DE96]">
                        {apkGuide.stepsTitle}
                      </p>
                      <ol className="space-y-2.5 text-xs sm:text-[13px] text-[#E2E8F0]">
                        {apkGuide.steps.map((step, index) => (
                          <li key={index} className="flex items-start gap-2.5">
                            <span className="w-5 h-5 rounded-md bg-white/10 border border-[var(--fest-accent)]/40 text-[#F4DE96] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                              {index + 1}
                            </span>
                            <span className="leading-relaxed">{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>

                    <div className="space-y-1.5 text-[11px] text-[#94A3B8] leading-snug">
                      <p className="text-[#F4DE96]/90">{apkGuide.festivalNote}</p>
                      <p>{apkGuide.securityNote}</p>
                      <p>{apkGuide.iosNote}</p>
                      <a
                        href={APK_RELEASES_PAGE_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#E5C158] hover:underline pt-1 font-medium"
                      >
                        <span>{apkGuide.openReleasesLabel}</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                ) : isInstallable ? (
                  <div className="space-y-3">
                    <p className="leading-relaxed">
                      <strong className="text-[#F4F6FA]">{appName}</strong> install karva mate niche
                      aavela button par 1 var tap karo — seedhu tamara phone ni Home Screen par
                      full-screen app aavi jashe.
                    </p>
                    <button
                      type="button"
                      onClick={async () => {
                        const accepted = await install();
                        if (accepted) setShowGuide(false);
                      }}
                      className="w-full min-h-[48px] px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-sm font-bold hover:brightness-105 flex items-center justify-center gap-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4DE96]"
                    >
                      <Download className="w-4 h-4 stroke-[2.25]" aria-hidden="true" />
                      <span>Install on Home Screen Now</span>
                    </button>
                  </div>
                ) : isInIframe ? (
                  <div className="space-y-3.5">
                    <p className="leading-relaxed">
                      Preview box ni andar thi direct install nathi thatu. Niche{' '}
                      <strong className="text-[#F4DE96]">Open in Chrome</strong> par tap karo, etle
                      Chrome ma open thaine seedhi{' '}
                      <strong className="text-[#F4F6FA]">Home Screen</strong> par install thai jashe.
                    </p>

                    <a
                      href={directInstallUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[48px] px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-sm font-bold hover:brightness-105 flex items-center justify-center gap-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4DE96]"
                    >
                      <span>Open in Chrome to Install</span>
                      <ExternalLink className="w-4 h-4" aria-hidden="true" />
                    </a>

                    <button
                      type="button"
                      onClick={() => void handleCopy('pwa', directInstallUrl)}
                      className="w-full min-h-[44px] px-4 rounded-xl border border-[#24396B] bg-[var(--fest-bg)] text-xs font-semibold text-[#F4DE96] hover:bg-white/5 flex items-center justify-center gap-2 transition-colors"
                    >
                      {copiedKey === 'pwa' ? (
                        <>
                          <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                          <span>App Link Copied — Paste in Chrome</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4 text-[#E5C158]" aria-hidden="true" />
                          <span>Copy App Link</span>
                        </>
                      )}
                    </button>
                  </div>
                ) : isIOS ? (
                  <ol className="space-y-3 text-sm text-[#E2E8F0]">
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-lg bg-[#14274E] border border-[#D4AF37]/35 text-[#F4DE96] text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        1
                      </span>
                      <span className="leading-relaxed">
                        Safari ma niche <strong className="text-[#F4DE96]">Share</strong> button{' '}
                        <Share className="inline w-3.5 h-3.5 text-[#E5C158] align-text-bottom" aria-hidden="true" />{' '}
                        par tap karo.
                      </span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-lg bg-[#14274E] border border-[#D4AF37]/35 text-[#F4DE96] text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        2
                      </span>
                      <span className="leading-relaxed">
                        Scroll karine <strong className="text-[#F4DE96]">Add to Home Screen</strong>{' '}
                        select karo.
                      </span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-lg bg-[#14274E] border border-[#D4AF37]/35 text-[#F4DE96] text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        3
                      </span>
                      <span className="leading-relaxed">
                        Upar <strong className="text-[#F4DE96]">Add</strong> par tap karo — app Home
                        Screen par aavi jashe.
                      </span>
                    </li>
                  </ol>
                ) : (
                  <ol className="space-y-3 text-sm text-[#E2E8F0]">
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-lg bg-[#14274E] border border-[#D4AF37]/35 text-[#F4DE96] text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        1
                      </span>
                      <span className="leading-relaxed">
                        Chrome ma upar right side{' '}
                        <strong className="text-[#F4DE96]">⋮ (3 dots menu)</strong>{' '}
                        <Smartphone className="inline w-3.5 h-3.5 text-[#E5C158] align-text-bottom" aria-hidden="true" />{' '}
                        par tap karo.
                      </span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-lg bg-[#14274E] border border-[#D4AF37]/35 text-[#F4DE96] text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        2
                      </span>
                      <span className="leading-relaxed">
                        <strong className="text-[#F4DE96]">Install app</strong> athva{' '}
                        <strong className="text-[#F4DE96]">Add to Home screen</strong> par tap karo.
                      </span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-lg bg-[#14274E] border border-[#D4AF37]/35 text-[#F4DE96] text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        3
                      </span>
                      <span className="leading-relaxed">
                        <strong className="text-[#F4DE96]">Install</strong> par tap karta j MR SOLANKI
                        AI tamari Home Screen par full-screen app bani jashe.
                      </span>
                    </li>
                  </ol>
                )}

                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="w-full min-h-[44px] mt-1 rounded-xl border border-white/15 text-[#CBD5E1] hover:text-[#F4F6FA] hover:bg-white/5 text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
                >
                  Close
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
