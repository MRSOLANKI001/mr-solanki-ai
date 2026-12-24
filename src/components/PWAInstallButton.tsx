import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, ExternalLink, Share, Smartphone, X } from './Icons';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { BrandLogo } from './BrandLogo';

interface PWAInstallButtonProps {
  appName: string;
  customLogo: string | null;
  variant?: 'header' | 'subtle';
}

export function PWAInstallButton({
  appName,
  customLogo,
  variant = 'header',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Auto-open the install sheet when user launches via /?install=1 from preview
  useEffect(() => {
    if (typeof window === 'undefined' || isInstalled) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('install') === '1') {
      setShowGuide(true);
    }
  }, [isInstalled]);

  // Suppress install affordance when already running in installed standalone mode
  if (isInstalled) {
    return null;
  }

  const directInstallUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/?install=1` : '/?install=1';

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(directInstallUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <>
      {variant === 'header' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          aria-label={`Install ${appName} on Home Screen`}
          className="min-h-[44px] min-w-[44px] sm:px-3.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] font-semibold text-xs flex items-center justify-center gap-1.5 transition-all duration-150 hover:brightness-105 active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4DE96]"
        >
          <Download className="w-4 h-4 stroke-[2.25]" aria-hidden="true" />
          <span className="hidden sm:inline">Install App</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleClick()}
          aria-label={`Install ${appName} on Home Screen`}
          className="mt-5 min-h-[44px] px-4 py-2 rounded-xl border border-[#D4AF37]/40 bg-[#0B152C]/90 text-xs font-semibold text-[#F4DE96] hover:bg-[#122244] hover:border-[#E5C158] flex items-center justify-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
        >
          <Download className="w-4 h-4 text-[#E5C158]" aria-hidden="true" />
          <span>Add to Home Screen</span>
        </button>
      )}

      {showGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#020611]/80 backdrop-blur-xs sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-guide-title"
          >
            <div className="w-full sm:max-w-md bg-[#0B152C] border border-[#D4AF37]/30 rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden text-left">
              <div className="sm:hidden pt-3 pb-1 flex justify-center">
                <div className="w-10 h-1.5 rounded-full bg-[#24396B]" aria-hidden="true" />
              </div>

              <div className="flex items-center justify-between px-5 py-4 border-b border-[#D4AF37]/14">
                <div className="flex items-center gap-3 min-w-0">
                  <BrandLogo customLogo={customLogo} appName={appName} size="sm" />
                  <div className="min-w-0">
                    <h2
                      id="pwa-install-guide-title"
                      className="text-base font-bold tracking-[0.06em] text-[#F4DE96] truncate"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      Install {appName}
                    </h2>
                    <p className="text-[11px] text-[#94A3B8] truncate">
                      Home Screen par full-screen app install karo
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close install instructions"
                  className="min-h-[44px] min-w-[44px] -mr-2 rounded-xl text-[#94A3B8] hover:text-[#F4F6FA] hover:bg-[#14254B] flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-sm text-[#CBD5E1]">
                {isInstallable ? (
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
                      Preview box ni andar thi direct download nathi thatu. Niche{' '}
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
                      onClick={() => void handleCopyUrl()}
                      className="w-full min-h-[44px] px-4 rounded-xl border border-[#24396B] bg-[#060D1F] text-xs font-semibold text-[#F4DE96] hover:bg-[#101E3D] flex items-center justify-center gap-2 transition-colors"
                    >
                      {copiedUrl ? (
                        <>
                          <Check className="w-4 h-4 text-[#E5C158]" aria-hidden="true" />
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

                {!isInstallable && (
                  <button
                    type="button"
                    onClick={() => setShowGuide(false)}
                    className="w-full min-h-[44px] mt-1 rounded-xl border border-[#1E325D] text-[#CBD5E1] hover:text-[#F4F6FA] hover:bg-[#101E3D] text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
                  >
                    Close
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
