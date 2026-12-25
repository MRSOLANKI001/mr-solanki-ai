import { memo, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  AlertCircle,
  CalendarClock,
  Check,
  ContactRound,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  PlayCircle,
  RotateCcw,
  Search,
  Settings,
  Square,
  StickyNote,
  Timer,
  Volume2,
} from './Icons';
import type {
  AssistantAction,
  ChatMessage,
  PendingSheetAction,
  VoiceLanguage,
} from '../types/chat';
import { formatTimeShort } from '../utils/storage';
import { getBestLaunchTarget } from '../utils/assistantActions';
import {
  isContactPickerSupported,
  pickPhoneContacts,
} from '../utils/wakeWordAndContacts';
import { BrandLogo } from './BrandLogo';

interface MessageBubbleProps {
  message: ChatMessage;
  appName: string;
  customLogo: string | null;
  isSpeaking: boolean;
  isLoadingSpeech: boolean;
  onSpeak: (messageId: string, content: string, language?: VoiceLanguage) => void;
  onRetry?: (messageId: string) => void;
  onResolveContactPhone?: (
    messageId: string,
    contactName: string,
    phoneNumber: string,
    action: AssistantAction
  ) => void;
  onOpenSchedules?: () => void;
  onConfirmSheetAction?: (messageId: string, action: PendingSheetAction) => void;
  onCancelSheetAction?: (messageId: string) => void;
  onDownloadCreatedFileXlsx?: (workbookId: string) => void;
  onDownloadCreatedFileCsv?: (workbookId: string) => void;
  onOpenCreatedFile?: (workbookId: string) => void;
}

function renderInlineFormatting(text: string): ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#F8FAFC]">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-[#060D1F] border border-[#D4AF37]/20 text-[#F4DE96] text-[0.88em] font-mono"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{token}</span>;
  });
}

function renderFormattedText(content: string): ReactNode {
  const lines = content.split('\n');
  const blocks: ReactNode[] = [];
  let listItems: string[] = [];
  let listType: 'ul' | 'ol' | null = null;

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0 || !listType) return;
    if (listType === 'ul') {
      blocks.push(
        <ul key={`${keyPrefix}-ul`} className="list-disc pl-5 space-y-1 my-1.5">
          {listItems.map((item, i) => (
            <li key={i}>{renderInlineFormatting(item)}</li>
          ))}
        </ul>
      );
    } else {
      blocks.push(
        <ol key={`${keyPrefix}-ol`} className="list-decimal pl-5 space-y-1 my-1.5">
          {listItems.map((item, i) => (
            <li key={i}>{renderInlineFormatting(item)}</li>
          ))}
        </ol>
      );
    }
    listItems = [];
    listType = null;
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
    const orderedMatch = line.match(/^\d+\.\s+(.+)$/);

    if (bulletMatch) {
      if (listType === 'ol') flushList(`line-${index}`);
      listType = 'ul';
      listItems.push(bulletMatch[1]);
    } else if (orderedMatch) {
      if (listType === 'ul') flushList(`line-${index}`);
      listType = 'ol';
      listItems.push(orderedMatch[1]);
    } else {
      flushList(`line-${index}`);
      if (line.length > 0) {
        const headingMatch = line.match(/^#{1,3}\s+(.+)$/);
        if (headingMatch) {
          blocks.push(
            <p key={`h-${index}`} className="font-semibold text-[#F4DE96] mt-2 first:mt-0">
              {renderInlineFormatting(headingMatch[1])}
            </p>
          );
        } else {
          blocks.push(
            <p key={`p-${index}`} className="mt-2 first:mt-0">
              {renderInlineFormatting(line)}
            </p>
          );
        }
      }
    }
  });

  flushList('end');
  return blocks;
}

function getActionIcon(type: AssistantAction['type']) {
  switch (type) {
    case 'make_call':
      return Phone;
    case 'send_whatsapp':
    case 'send_sms':
      return MessageCircle;
    case 'send_email':
      return Mail;
    case 'play_youtube':
      return PlayCircle;
    case 'search_web':
      return Search;
    case 'open_maps':
      return MapPin;
    case 'set_timer':
      return Timer;
    case 'add_note':
      return StickyNote;
    case 'schedule_message':
      return CalendarClock;
    case 'app_control':
      return Settings;
    default:
      return ExternalLink;
  }
}

export const MessageBubble = memo(function MessageBubble({
  message,
  appName,
  customLogo,
  isSpeaking,
  isLoadingSpeech,
  onSpeak,
  onRetry,
  onResolveContactPhone,
  onOpenSchedules,
  onConfirmSheetAction,
  onCancelSheetAction,
  onDownloadCreatedFileXlsx,
  onDownloadCreatedFileCsv,
  onOpenCreatedFile,
}: MessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const [inlinePhone, setInlinePhone] = useState('');
  const [pickFeedback, setPickFeedback] = useState<string | null>(null);
  const canPickFromPhone = isContactPickerSupported();
  const formattedContent = useMemo(
    () => (message.role === 'assistant' && !message.isError ? renderFormattedText(message.content) : null),
    [message.content, message.isError, message.role]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard rejection in restricted frames
    }
  };

  const handleInlineContactSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!message.action || !onResolveContactPhone) return;
    const cleaned = inlinePhone.trim();
    if (cleaned.replace(/\D/g, '').length < 3) return;
    onResolveContactPhone(
      message.id,
      message.action.contactName || 'Contact',
      cleaned,
      message.action
    );
    setInlinePhone('');
  };

  const handlePickFromPhone = async () => {
    if (!message.action || !onResolveContactPhone) return;
    setPickFeedback(null);
    const result = await pickPhoneContacts(false);
    if (!result.supported) {
      setPickFeedback('Phone Contact Picker works on Android Chrome. Or import .vcf in Settings.');
      return;
    }
    const chosen = result.contacts[0];
    if (chosen) {
      onResolveContactPhone(
        message.id,
        chosen.name || message.action.contactName || 'Contact',
        chosen.phone,
        message.action
      );
    }
  };

  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] sm:max-w-[72%] flex flex-col items-end">
          <div className="px-4 py-3 rounded-2xl rounded-br-md bg-[#14274E] border border-[#D4AF37]/30 text-[#F4F6FA] text-[15px] leading-relaxed whitespace-pre-wrap break-words">
            {message.content}
          </div>
          <span className="mt-1.5 pr-1 text-[11px] text-[#94A3B8] tabular-nums">
            {formatTimeShort(message.timestamp)}
          </span>
        </div>
      </div>
    );
  }

  const action = message.action;
  const ActionIcon = action ? getActionIcon(action.type) : null;

  return (
    <div className="flex items-start gap-3">
      <BrandLogo customLogo={customLogo} appName={appName} size="xs" className="mt-0.5" />

      <div className="flex-1 min-w-0 max-w-[88%] sm:max-w-[78%]">
        <div
          className={`px-4 py-3.5 rounded-2xl rounded-tl-md text-[15px] leading-relaxed break-words ${
            message.isError
              ? 'bg-rose-950/40 border border-rose-400/35 text-rose-100'
              : 'bg-[#0C1730] border border-[#1E325D] text-[#E9EEF8]'
          }`}
        >
          {message.isError ? (
            <div className="space-y-2.5">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-1" aria-hidden="true" />
                <p>{message.content}</p>
              </div>
              {onRetry && (
                <button
                  type="button"
                  onClick={() => onRetry(message.id)}
                  className="min-h-[36px] px-3.5 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/45 text-xs font-semibold text-[#F4DE96] hover:bg-[#D4AF37]/30 inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              )}
            </div>
          ) : (
            formattedContent
          )}

          {/* Action Execution Bar inside Assistant Message */}
          {action && ActionIcon && (
            <div
              className="mt-3 pt-3 border-t border-[#D4AF37]/18"
              data-testid="assistant-action-card"
            >
              {action.needsPhoneNumber ? (
                <div className="space-y-2.5">
                  {canPickFromPhone && (
                    <button
                      type="button"
                      onClick={() => void handlePickFromPhone()}
                      className="w-full min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-xs font-semibold hover:brightness-105 flex items-center justify-center gap-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4DE96]"
                    >
                      <ContactRound className="w-4 h-4" aria-hidden="true" />
                      <span>Pick {action.contactName} from Phone Contacts</span>
                    </button>
                  )}

                  <form
                    onSubmit={handleInlineContactSubmit}
                    className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
                  >
                    <label htmlFor={`inline-phone-${message.id}`} className="sr-only">
                      Phone number for {action.contactName}
                    </label>
                    <input
                      id={`inline-phone-${message.id}`}
                      type="tel"
                      inputMode="tel"
                      value={inlinePhone}
                      onChange={(e) => setInlinePhone(e.target.value)}
                      placeholder={`Enter ${action.contactName}'s number...`}
                      className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#060D1F] border border-[#24396B] text-sm text-[#F4F6FA] placeholder-[#64748B] focus:outline-none focus:border-[#E5C158]"
                    />
                    <button
                      type="submit"
                      disabled={inlinePhone.replace(/\D/g, '').length < 3}
                      className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-xs font-semibold hover:brightness-105 disabled:opacity-40 flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4DE96]"
                    >
                      <ActionIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {action.type === 'send_whatsapp'
                          ? 'Save & WhatsApp'
                          : action.type === 'send_sms'
                            ? 'Save & Message'
                            : 'Save & Call'}
                      </span>
                    </button>
                  </form>

                  {pickFeedback && (
                    <p className="text-xs text-[#F4DE96]/90">{pickFeedback}</p>
                  )}
                </div>
              ) : action.targetUrl ? (
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#14274E] border border-[#D4AF37]/30 flex items-center justify-center shrink-0">
                      <ActionIcon className="w-4 h-4 text-[#E5C158]" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#F4DE96] truncate">
                        {action.label}
                      </p>
                      {action.subtitle && (
                        <p className="text-xs text-[#94A3B8] truncate">{action.subtitle}</p>
                      )}
                    </div>
                  </div>

                  {(() => {
                    const launchTarget = getBestLaunchTarget(action);
                    return (
                      <a
                        href={launchTarget.url}
                        target={launchTarget.openInNewTab ? '_blank' : undefined}
                        rel={launchTarget.openInNewTab ? 'noopener noreferrer' : undefined}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-xs font-semibold hover:brightness-105 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4DE96]"
                      >
                        <span>
                          {action.type === 'make_call'
                            ? 'Call Now'
                            : action.type === 'send_whatsapp'
                              ? 'Open WhatsApp'
                              : action.type === 'send_sms'
                                ? 'Send Message'
                                : 'Open Now'}
                        </span>
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    );
                  })()}
                </div>
              ) : action.type === 'schedule_message' ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-xl bg-[#14274E] border border-[#D4AF37]/30 flex items-center justify-center shrink-0 mt-0.5">
                      <ActionIcon className="w-4 h-4 text-[#E5C158]" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#F4DE96] leading-snug break-words">
                        {action.label}
                      </p>
                      {action.subtitle && (
                        <p className="text-xs text-[#CBD5E1] leading-snug break-words mt-0.5">
                          {action.subtitle}
                        </p>
                      )}
                    </div>
                  </div>
                  {onOpenSchedules && (
                    <button
                      type="button"
                      onClick={onOpenSchedules}
                      className="w-full sm:w-auto min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-xs font-semibold hover:brightness-105 whitespace-nowrap shrink-0"
                    >
                      Manage
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2.5 text-xs text-[#F4DE96]">
                  <ActionIcon className="w-4 h-4 text-[#E5C158] shrink-0" aria-hidden="true" />
                  <span className="font-medium">{action.label}</span>
                  {action.subtitle && (
                    <>
                      <span className="text-[#475569]" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-[#CBD5E1] truncate">{action.subtitle}</span>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Mandatory Confirmation Card for Proposed Sheet / Excel Changes */}
          {!message.isError && message.sheetAction && (() => {
            const isLocalExcel = message.sheetAction.spreadsheetId.startsWith('local-excel:');
            const targetLabel = isLocalExcel ? 'Excel / CSV' : 'Google Sheet';
            return (
            <div
              className="mt-3 rounded-xl bg-[#060D1F] border border-[#D4AF37]/40 p-3 space-y-2.5"
              data-testid="sheet-action-card"
            >
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#14274E] border border-[#D4AF37]/30 flex items-center justify-center shrink-0 mt-0.5">
                  <FileSpreadsheet className="w-4 h-4 text-[#E5C158]" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[#F4DE96] leading-snug">
                    {message.sheetAction.operation === 'append_rows'
                      ? `Add Row to ${targetLabel}`
                      : message.sheetAction.operation === 'update_range'
                        ? `Update ${targetLabel} Cells`
                        : `Clear ${targetLabel} Range`}
                  </p>
                  <p className="text-[11px] text-[#CBD5E1] leading-snug mt-0.5">
                    {message.sheetAction.summary} · {message.sheetAction.spreadsheetTitle} ({message.sheetAction.tabName}
                    {message.sheetAction.range ? `!${message.sheetAction.range}` : ''})
                  </p>
                </div>
              </div>

              {message.sheetAction.values && message.sheetAction.values.length > 0 && (
                <div className="rounded-lg bg-[#0B152C] border border-[#1E325D] px-2.5 py-2 text-[11px] text-[#E2E8F0] font-mono overflow-x-auto">
                  {message.sheetAction.values.map((row, idx) => (
                    <div key={idx} className="whitespace-nowrap">
                      {row.join(' | ')}
                    </div>
                  ))}
                </div>
              )}

              {message.sheetActionStatus === 'applied' ? (
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {isLocalExcel
                      ? 'Applied to Excel / CSV — click download icon for .xlsx'
                      : 'Saved to Google Sheet'}
                  </span>
                </p>
              ) : message.sheetActionStatus === 'cancelled' ? (
                <p className="text-xs text-[#94A3B8]">Cancelled — no changes made.</p>
              ) : (
                <div className="space-y-2">
                  {message.sheetActionStatus === 'error' && message.sheetActionError && (
                    <p className="text-[11px] text-rose-200">{message.sheetActionError}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={message.sheetActionStatus === 'applying'}
                      onClick={() =>
                        onConfirmSheetAction?.(message.id, message.sheetAction!)
                      }
                      className="min-h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-xs font-semibold hover:brightness-105 inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      {message.sheetActionStatus === 'applying' && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      )}
                      <span>
                        {message.sheetActionStatus === 'error'
                          ? isLocalExcel
                            ? 'Retry Apply'
                            : 'Retry Save'
                          : message.sheetAction.operation === 'clear_range'
                            ? 'Confirm Clear'
                            : isLocalExcel
                              ? 'Confirm & Apply'
                              : 'Confirm & Save'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={message.sheetActionStatus === 'applying'}
                      onClick={() => onCancelSheetAction?.(message.id)}
                      className="min-h-[38px] px-3.5 rounded-xl border border-[#24396B] text-xs font-medium text-[#CBD5E1] hover:text-white disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
            );
          })()}

          {/* Created & Stored File Card (Instant Live Excel / CSV Creation) */}
          {!message.isError && message.createdFile && (() => {
            const file = message.createdFile;
            const previewHeader = file.previewRows[0] ?? [];
            const previewBody = file.previewRows.slice(1);
            return (
              <div
                className="mt-3 rounded-xl bg-[#060D1F] border border-[#D4AF37]/45 p-3 space-y-2.5"
                data-testid="created-file-card"
              >
                <div className="flex items-start gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-[#14274E] border border-[#D4AF37]/35 flex items-center justify-center shrink-0 mt-0.5">
                    <FileSpreadsheet className="w-4 h-4 text-[#E5C158]" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#F4DE96] truncate">
                      {file.fileName}
                    </p>
                    <p className="text-[11px] text-emerald-300/95 inline-flex items-center gap-1 mt-0.5">
                      <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span className="tabular-nums">
                        Saved locally · {file.rowCount} rows × {file.colCount} cols
                      </span>
                    </p>
                  </div>
                </div>

                {previewHeader.length > 0 && (
                  <div className="rounded-lg bg-[#0B152C] border border-[#1E325D] overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-[#102041]/80 text-[#F4DE96]">
                          {previewHeader.slice(0, 6).map((cell, cIdx) => (
                            <th
                              key={cIdx}
                              className="px-2.5 py-1.5 font-semibold border-b border-r border-[#1E325D] whitespace-nowrap last:border-r-0"
                            >
                              {cell}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      {previewBody.length > 0 && (
                        <tbody>
                          {previewBody.map((row, rIdx) => (
                            <tr key={rIdx} className="text-[#CBD5E1]">
                              {previewHeader.slice(0, 6).map((_, cIdx) => (
                                <td
                                  key={cIdx}
                                  className="px-2.5 py-1 border-b border-r border-[#1E325D]/60 whitespace-nowrap last:border-r-0 max-w-[140px] truncate"
                                >
                                  {row[cIdx] ?? ''}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      )}
                    </table>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="created-file-download-xlsx"
                    onClick={() => onDownloadCreatedFileXlsx?.(file.workbookId)}
                    className="min-h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-xs font-semibold hover:brightness-105 inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Download .xlsx</span>
                  </button>
                  <button
                    type="button"
                    data-testid="created-file-download-csv"
                    onClick={() => onDownloadCreatedFileCsv?.(file.workbookId)}
                    className="min-h-[38px] px-3 rounded-xl bg-[#13254B] border border-[#D4AF37]/35 text-xs font-semibold text-[#F4DE96] hover:bg-[#193262] inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>CSV</span>
                  </button>
                  <button
                    type="button"
                    data-testid="created-file-open"
                    onClick={() => onOpenCreatedFile?.(file.workbookId)}
                    className="min-h-[38px] px-3 rounded-xl border border-[#24396B] text-xs font-medium text-[#CBD5E1] hover:text-[#F4DE96] hover:border-[#D4AF37]/40 inline-flex items-center gap-1.5"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Open & Edit</span>
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Compact Live Data Sources */}
          {!message.isError && message.sources && message.sources.length > 0 && (
            <div
              className="mt-3 pt-2.5 border-t border-[#D4AF37]/15 flex flex-wrap items-center gap-1.5"
              data-testid="live-sources"
            >
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#E5C158] mr-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                Live
              </span>
              {message.sources.slice(0, 3).map((src, idx) => (
                <a
                  key={`${src.url}-${idx}`}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 max-w-full px-2 py-0.5 rounded-md bg-[#060D1F]/80 border border-[#1E325D] hover:border-[#D4AF37]/45 text-[11px] text-[#CBD5E1] hover:text-[#F4DE96] transition-colors truncate"
                >
                  <span className="truncate max-w-[140px]">
                    {src.source || src.title}
                  </span>
                  <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-75" aria-hidden="true" />
                </a>
              ))}
            </div>
          )}
        </div>

        {/* Message Actions Row */}
        <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
          {!message.isError && (
            <>
              <button
                type="button"
                onClick={() => onSpeak(message.id, message.content, message.language)}
                aria-label={
                  isSpeaking
                    ? 'Stop reading reply aloud'
                    : isLoadingSpeech
                      ? 'Preparing audio reply'
                      : 'Read reply aloud'
                }
                aria-pressed={isSpeaking}
                className={`min-h-[36px] px-2.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158] ${
                  isSpeaking
                    ? 'bg-[#D4AF37]/20 text-[#F4DE96] border border-[#D4AF37]/45'
                    : 'text-[#CBD5E1] hover:text-[#F4DE96] hover:bg-[#101E3D]'
                }`}
              >
                {isLoadingSpeech ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E5C158]" aria-hidden="true" />
                    <span className="whitespace-nowrap">Preparing</span>
                  </>
                ) : isSpeaking ? (
                  <>
                    <Square className="w-3 h-3 fill-[#E5C158] text-[#E5C158]" aria-hidden="true" />
                    <span className="whitespace-nowrap">Stop</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-[#E5C158]" aria-hidden="true" />
                    <span className="whitespace-nowrap">Listen</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleCopy}
                aria-label={copied ? 'Reply copied' : 'Copy reply text'}
                className="min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-[#94A3B8] hover:text-[#F4F6FA] hover:bg-[#101E3D] flex items-center gap-1.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#E5C158]" aria-hidden="true" />
                    <span className="whitespace-nowrap text-[#F4DE96]">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="whitespace-nowrap">Copy</span>
                  </>
                )}
              </button>

              <span className="text-[#475569]" aria-hidden="true">
                ·
              </span>
            </>
          )}

          <span className="text-[11px] text-[#94A3B8] tabular-nums">
            {formatTimeShort(message.timestamp)}
          </span>
        </div>
      </div>
    </div>
  );
});
