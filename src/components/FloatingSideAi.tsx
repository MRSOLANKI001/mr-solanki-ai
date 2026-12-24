import { useRef, useState, type FormEvent, type PointerEvent } from 'react';
import type { AssistantAction, VoiceLanguage } from '../types/chat';
import {
  buildSideAiGuide,
  clampSideOrbPosition,
  detectSplitScreenPlatform,
  getSideActionLabels,
  supportsDocumentPip,
} from '../utils/floatingSideAi';
import { getBestLaunchTarget } from '../utils/assistantActions';
import {
  ExternalLink,
  Mic,
  MicOff,
  SendHorizontal,
  Smartphone,
  X,
} from './Icons';

interface FloatingSideAiProps {
  appName: string;
  language: VoiceLanguage;
  lastLaunchedApp: AssistantAction | null;
  lastAssistantReply: string;
  isListening: boolean;
  isSending: boolean;
  isExpanded: boolean;
  isPipOpen: boolean;
  pipNotice: string | null;
  onToggleExpand: () => void;
  onClose: () => void;
  onToggleMic: () => void;
  onQuickSend: (text: string) => void;
  onOpenPip: () => void;
  onClosePip: () => void;
  onClearPipNotice: () => void;
}

export function FloatingSideAi({
  appName,
  language,
  lastLaunchedApp,
  lastAssistantReply,
  isListening,
  isSending,
  isExpanded,
  isPipOpen,
  pipNotice,
  onToggleExpand,
  onClose,
  onToggleMic,
  onQuickSend,
  onOpenPip,
  onClosePip,
  onClearPipNotice,
}: FloatingSideAiProps) {
  const [yPercent, setYPercent] = useState(64);
  const [draft, setDraft] = useState('');
  const [showGuide, setShowGuide] = useState(false);
  const dragStartRef = useRef<{ startY: number; startPercent: number; moved: boolean } | null>(
    null
  );

  const labels = getSideActionLabels(language);
  const platform = detectSplitScreenPlatform(
    typeof navigator !== 'undefined' ? navigator.userAgent : ''
  );
  const canUsePip = supportsDocumentPip();
  const guide = buildSideAiGuide(platform, language, lastLaunchedApp?.label);
  const launchTarget = lastLaunchedApp?.targetUrl
    ? getBestLaunchTarget(lastLaunchedApp)
    : null;

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    dragStartRef.current = {
      startY: e.clientY,
      startPercent: yPercent,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const start = dragStartRef.current;
    if (!start) return;
    const deltaY = e.clientY - start.startY;
    if (Math.abs(deltaY) > 6) {
      start.moved = true;
    }
    const vh = Math.max(400, window.innerHeight || 700);
    setYPercent(clampSideOrbPosition(start.startPercent + (deltaY / vh) * 100));
  };

  const handlePointerUp = () => {
    const start = dragStartRef.current;
    dragStartRef.current = null;
    if (!start?.moved) {
      onToggleExpand();
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || isSending) return;
    setDraft('');
    onQuickSend(cleaned);
  };

  if (!isExpanded) {
    return (
      <div
        className="fixed right-2.5 z-40 flex flex-col items-end gap-1.5"
        style={{ top: `${yPercent}%`, transform: 'translateY(-50%)' }}
        data-testid="floating-side-ai-orb"
      >
        <button
          type="button"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          aria-label={labels.orbLabel}
          title={labels.orbLabel}
          className={`relative w-12 h-12 rounded-2xl border-2 flex items-center justify-center shadow-[0_8px_24px_rgba(0,0,0,0.45)] transition-transform active:scale-95 touch-none select-none cursor-grab active:cursor-grabbing ${
            isListening
              ? 'bg-rose-600 border-rose-300 text-white animate-pulse'
              : 'bg-[var(--fest-surface)] border-[var(--fest-accent)] text-[var(--fest-accent-light)]'
          }`}
        >
          {isListening ? (
            <Mic className="w-5 h-5" aria-hidden="true" />
          ) : (
            <span className="text-xs font-extrabold tracking-tight text-[var(--fest-accent-light)]">AI</span>
          )}
          <span
            className={`absolute -top-1 -left-1 w-3 h-3 rounded-full border-2 border-[var(--fest-bg)] ${
              isPipOpen ? 'bg-emerald-400' : 'bg-[var(--fest-accent)]'
            }`}
            aria-hidden="true"
          />
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Floating Side AI Assistant"
      data-testid="floating-side-ai-panel"
      className="fixed right-2.5 sm:right-4 top-16 sm:top-[76px] z-40 w-[292px] sm:w-[320px] max-w-[calc(100vw-20px)] rounded-2xl bg-[var(--fest-surface)] border border-[var(--fest-accent)]/60 shadow-[0_18px_50px_rgba(0,0,0,0.65)] backdrop-blur-md overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 bg-[var(--fest-bg)] border-b border-[var(--fest-accent)]/30">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isListening
                ? 'bg-rose-400 animate-pulse'
                : isPipOpen
                  ? 'bg-emerald-400'
                  : 'bg-[var(--fest-accent)]'
            }`}
            aria-hidden="true"
          />
          <p className="text-xs font-bold tracking-wide text-[var(--fest-accent-light)] truncate">
            {appName} · Side AI
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleExpand}
            aria-label="Minimize side AI"
            title="Minimize"
            className="w-7 h-7 rounded-lg text-[#94A3B8] hover:text-[#F4DE96] hover:bg-[#14274E] flex items-center justify-center text-sm font-bold"
          >
            –
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={labels.hideLabel}
            title={labels.hideLabel}
            className="w-7 h-7 rounded-lg text-[#94A3B8] hover:text-white hover:bg-[#14274E] flex items-center justify-center"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-3 space-y-2.5 max-h-[55vh] overflow-y-auto">
        {/* Last opened app quick link */}
        {lastLaunchedApp && launchTarget && (
          <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[#13254B] border border-[#E5C158]/35">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#F4DE96] truncate">
                {lastLaunchedApp.label}
              </p>
              <p className="text-[10px] text-[#CBD5E1] truncate">
                {isPipOpen ? labels.popOutActive : 'Quick re-open'}
              </p>
            </div>
            <a
              href={launchTarget.url}
              target={launchTarget.openInNewTab ? '_blank' : undefined}
              rel={launchTarget.openInNewTab ? 'noopener noreferrer' : undefined}
              className="min-h-[30px] px-2.5 rounded-lg bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-[11px] font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
            >
              <span>{labels.openLastApp}</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          </div>
        )}

        {/* Latest reply preview */}
        <div className="rounded-xl bg-[#060D1F] border border-[#1E325D] px-2.5 py-2 text-xs text-[#E2E8F0] leading-relaxed max-h-24 overflow-y-auto">
          {isListening
            ? labels.listening
            : lastAssistantReply
              ? lastAssistantReply.slice(0, 260)
              : labels.emptyReply}
        </div>

        {/* Always-on-top Pop Out (Desktop Chrome/Edge) + Split Screen Guide */}
        <div className="flex flex-wrap items-center gap-1.5">
          {canUsePip && (
            <button
              type="button"
              data-testid="side-ai-popout-btn"
              onClick={isPipOpen ? onClosePip : onOpenPip}
              className={`min-h-[36px] flex-1 px-2.5 rounded-xl text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 border whitespace-nowrap transition-colors ${
                isPipOpen
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                  : 'bg-[#14274E] border-[#D4AF37]/45 text-[#F4DE96] hover:bg-[#1C3362]'
              }`}
            >
              <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{isPipOpen ? labels.popOutActive : labels.popOutBtn}</span>
            </button>
          )}
          <button
            type="button"
            data-testid="side-ai-split-guide-btn"
            onClick={() => setShowGuide((prev) => !prev)}
            className="min-h-[36px] flex-1 px-2.5 rounded-xl border border-[#24396B] bg-[#060D1F] text-[11px] font-medium text-[#CBD5E1] hover:text-[#F4DE96] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Smartphone className="w-3 h-3 text-[#E5C158] shrink-0" aria-hidden="true" />
            <span>{labels.splitGuideBtn}</span>
          </button>
        </div>

        {pipNotice && (
          <div className="flex items-start justify-between gap-2 rounded-xl bg-amber-950/50 border border-amber-500/40 px-2.5 py-2 text-[11px] text-amber-100">
            <span>{pipNotice}</span>
            <button
              type="button"
              onClick={onClearPipNotice}
              aria-label="Dismiss floating notice"
              className="text-amber-200 hover:text-white shrink-0"
            >
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>
        )}

        {(showGuide || !canUsePip) && (
          <div
            data-testid="side-ai-split-guide"
            className="rounded-xl bg-[#060D1F] border border-[#D4AF37]/25 p-2.5 space-y-1.5"
          >
            <p className="text-[11px] font-semibold text-[#F4DE96]">{guide.title}</p>
            <p className="text-[10px] text-[#94A3B8]">{guide.subtitle}</p>
            <ol className="list-decimal list-inside space-y-1 text-[10.5px] text-[#E2E8F0] leading-snug">
              {guide.steps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
            <p className="text-[10px] text-[#CBD5E1]/85 leading-snug pt-1 border-t border-[#1E325D]">
              {guide.limitationNote}
            </p>
          </div>
        )}
      </div>

      {/* Quick Voice + Text Footer */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-1.5 px-2.5 py-2 bg-[#060D1F] border-t border-[#D4AF37]/20"
      >
        <button
          type="button"
          onClick={onToggleMic}
          aria-label={labels.micLabel}
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
            isListening
              ? 'bg-rose-600 text-white'
              : 'bg-gradient-to-br from-[#D4AF37] to-[#E5C158] text-[#060D1F]'
          }`}
        >
          {isListening ? (
            <MicOff className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Mic className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={labels.askPlaceholder}
          aria-label={labels.askPlaceholder}
          className="flex-1 min-w-0 h-9 rounded-xl bg-[#0B152C] border border-[#24396B] px-2.5 text-xs text-white placeholder:text-[#64748B] focus:outline-none focus:border-[#E5C158]"
        />
        <button
          type="submit"
          disabled={!draft.trim() || isSending}
          aria-label={labels.sendLabel}
          className="w-9 h-9 rounded-xl border border-[#D4AF37]/40 bg-[#14274E] text-[#F4DE96] flex items-center justify-center shrink-0 disabled:opacity-40"
        >
          <SendHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </form>
    </aside>
  );
}
