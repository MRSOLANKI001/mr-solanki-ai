import { Bell, Check, ExternalLink, X } from './Icons';
import type { ScheduledMessage } from '../types/chat';
import {
  CHANNEL_META,
  formatScheduledDateTime,
} from '../utils/scheduledMessages';

interface DueMessageBannerProps {
  items: ScheduledMessage[];
  onSendNow: (item: ScheduledMessage) => void;
  onSnooze: (id: string, minutes: number) => void;
  onMarkSent: (id: string) => void;
  onOpenManager: () => void;
}

export function DueMessageBanner({
  items,
  onSendNow,
  onSnooze,
  onMarkSent,
  onOpenManager,
}: DueMessageBannerProps) {
  if (items.length === 0) return null;
  const current = items[0];
  const channelInfo = CHANNEL_META[current.channel];
  const displayTarget = current.recipientName || current.recipientAddress || current.appName || 'Reminder';

  return (
    <div
      role="alert"
      aria-live="assertive"
      data-testid="due-message-banner"
      className="px-3.5 py-2.5 bg-gradient-to-r from-[#2A1D07] to-[#1D1508] border-b border-[#E5C158]/65 shrink-0"
    >
      <div className="max-w-3xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <button
          type="button"
          onClick={onOpenManager}
          className="flex items-start gap-2.5 min-w-0 flex-1 text-left"
        >
          <span className="mt-0.5 w-7 h-7 rounded-lg bg-[#D4AF37]/20 border border-[#E5C158]/60 flex items-center justify-center shrink-0">
            <Bell className="w-3.5 h-3.5 text-[#F4DE96]" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-[#F4DE96] truncate">
              Due Now · {current.appName || channelInfo.shortLabel} → {displayTarget}
              {items.length > 1 ? ` (+${items.length - 1} more)` : ''}
            </p>
            <p className="text-[11px] text-[#E2E8F0] line-clamp-1">
              {current.message} · {formatScheduledDateTime(current.scheduledFor)}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onSendNow(current)}
            data-testid="due-send-now-btn"
            className="min-h-[36px] px-3 rounded-lg bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap hover:brightness-105"
          >
            <span>{channelInfo.actionLabel}</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onSnooze(current.id, 10)}
            className="min-h-[36px] px-2.5 rounded-lg bg-[#14274E] border border-[#D4AF37]/30 text-[11px] font-medium text-[#F4DE96] hover:bg-[#1B3363] whitespace-nowrap"
          >
            +10m
          </button>

          <button
            type="button"
            onClick={() => onMarkSent(current.id)}
            aria-label="Mark message as sent"
            title="Done"
            className="min-h-[36px] min-w-[36px] rounded-lg bg-[#0C1730] border border-[#24396B] text-emerald-300 hover:bg-emerald-950/40 flex items-center justify-center"
          >
            <Check className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onMarkSent(current.id)}
            aria-label="Dismiss due message"
            className="min-h-[36px] min-w-[36px] rounded-lg text-[#94A3B8] hover:text-white flex items-center justify-center sm:hidden"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
