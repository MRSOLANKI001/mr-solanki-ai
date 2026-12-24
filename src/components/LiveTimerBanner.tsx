import { Pause, Play, Timer, X } from './Icons';

export interface ActiveTimer {
  id: string;
  label: string;
  remainingSeconds: number;
  totalSeconds: number;
  isPaused: boolean;
  isFinished: boolean;
}

interface LiveTimerBannerProps {
  timer: ActiveTimer | null;
  onTogglePause: () => void;
  onDismiss: () => void;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function LiveTimerBanner({
  timer,
  onTogglePause,
  onDismiss,
}: LiveTimerBannerProps) {
  if (!timer) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="live-timer-banner"
      className={`px-4 py-2 border-b flex items-center justify-between gap-3 shrink-0 ${
        timer.isFinished
          ? 'bg-[#2A1D07] border-[#E5C158]/60 text-[#F4DE96]'
          : 'bg-[#0C1936] border-[#D4AF37]/25 text-[#F4F6FA]'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <Timer className="w-4 h-4 text-[#E5C158] shrink-0" aria-hidden="true" />
        <span className="text-xs font-medium text-[#CBD5E1] truncate">
          {timer.isFinished ? `${timer.label} — Time is up` : timer.label}
        </span>
        <span className="text-sm font-bold text-[#F4DE96] tabular-nums shrink-0">
          {formatClock(timer.remainingSeconds)}
        </span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {!timer.isFinished && (
          <button
            type="button"
            onClick={onTogglePause}
            aria-label={timer.isPaused ? 'Resume timer' : 'Pause timer'}
            className="min-h-[34px] px-2.5 rounded-lg bg-[#14274E] border border-[#D4AF37]/30 text-xs font-medium text-[#F4DE96] hover:bg-[#1B3363] flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
          >
            {timer.isPaused ? (
              <>
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Resume</span>
              </>
            ) : (
              <>
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Pause</span>
              </>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss timer"
          className="min-h-[34px] min-w-[34px] rounded-lg text-[#94A3B8] hover:text-[#F4F6FA] hover:bg-[#14274E] flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
