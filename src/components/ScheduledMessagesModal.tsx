import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bell,
  CalendarClock,
  Check,
  Copy,
  ExternalLink,
  Mail,
  MessageCircle,
  Plus,
  Smartphone,
  StickyNote,
  Trash2,
  X,
} from './Icons';
import type {
  SavedContact,
  ScheduledChannel,
  ScheduledDeliveryMode,
  ScheduledMessage,
  VoiceLanguage,
} from '../types/chat';
import {
  CHANNEL_META,
  combineLocalDateTime,
  createScheduledId,
  formatScheduledCountdown,
  formatScheduledDateTime,
  getLocalDateInputValue,
  getLocalTimeInputValue,
  isScheduledMessageDue,
} from '../utils/scheduledMessages';

export interface WhatsAppCloudStatus {
  configured: boolean;
  cronConfigured: boolean;
  graphVersion: string;
  missingVars: string[];
  queuedCount: number;
  sendingCount: number;
  sentCount: number;
  failedCount: number;
}

interface ScheduledMessagesModalProps {
  items: ScheduledMessage[];
  contacts: SavedContact[];
  language: VoiceLanguage;
  cloudStatus: WhatsAppCloudStatus | null;
  isSyncingCloud: boolean;
  onRefreshCloud: () => Promise<void>;
  onRetryCloudJob: (item: ScheduledMessage) => Promise<void>;
  onSaveItem: (item: ScheduledMessage) => Promise<{ ok: boolean; error?: string }>;
  onDeleteItem: (id: string) => void;
  onMarkSent: (id: string) => void;
  onSnoozeItem: (id: string, minutes: number) => void;
  onSendNow: (item: ScheduledMessage) => void;
  onClose: () => void;
}

const OTHER_APP_OPTIONS = ['Instagram', 'Telegram', 'Facebook', 'LinkedIn', 'X (Twitter)'] as const;

function getChannelIcon(channel: ScheduledChannel) {
  switch (channel) {
    case 'whatsapp':
      return MessageCircle;
    case 'sms':
      return Smartphone;
    case 'email':
      return Mail;
    default:
      return StickyNote;
  }
}

export function ScheduledMessagesModal({
  items,
  contacts,
  language,
  cloudStatus,
  isSyncingCloud,
  onRefreshCloud,
  onRetryCloudJob,
  onSaveItem,
  onDeleteItem,
  onMarkSent,
  onSnoozeItem,
  onSendNow,
  onClose,
}: ScheduledMessagesModalProps) {
  const defaultWhen = useMemo(() => Date.now() + 15 * 60_000, []);
  const [activeTab, setActiveTab] = useState<'upcoming' | 'due' | 'sent'>(() =>
    items.some((item) => isScheduledMessageDue(item)) ? 'due' : 'upcoming'
  );
  const [isFormOpen, setIsFormOpen] = useState(() => items.length === 0);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [channel, setChannel] = useState<ScheduledChannel>('whatsapp');
  const [deliveryMode, setDeliveryMode] = useState<ScheduledDeliveryMode>('manual');
  const [templateName, setTemplateName] = useState('');
  const [templateLang, setTemplateLang] = useState('en_US');
  const [otherAppName, setOtherAppName] = useState<string>('Instagram');
  const [recipientName, setRecipientName] = useState('');
  const [recipientAddress, setRecipientAddress] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [dateStr, setDateStr] = useState(() => getLocalDateInputValue(defaultWhen));
  const [timeStr, setTimeStr] = useState(() => getLocalTimeInputValue(defaultWhen));
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [showCloudGuide, setShowCloudGuide] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notifPermission, setNotifPermission] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  const [nowTs, setNowTs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowTs(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const dueItems = useMemo(
    () => items.filter((i) => isScheduledMessageDue(i, nowTs)).sort((a, b) => a.scheduledFor - b.scheduledFor),
    [items, nowTs]
  );
  const upcomingItems = useMemo(
    () => items.filter((i) => i.status === 'pending' && i.scheduledFor > nowTs).sort((a, b) => a.scheduledFor - b.scheduledFor),
    [items, nowTs]
  );
  const sentItems = useMemo(
    () => items.filter((i) => i.status === 'sent').sort((a, b) => (b.sentAt ?? b.scheduledFor) - (a.sentAt ?? a.scheduledFor)),
    [items]
  );

  const visibleList =
    activeTab === 'due' ? dueItems : activeTab === 'sent' ? sentItems : upcomingItems;

  const resetForm = (baseTime = Date.now() + 15 * 60_000) => {
    setEditingId(null);
    setChannel('whatsapp');
    setDeliveryMode(cloudStatus?.configured ? 'cloud_api' : 'manual');
    setTemplateName('');
    setTemplateLang('en_US');
    setOtherAppName('Instagram');
    setRecipientName('');
    setRecipientAddress('');
    setSubject('');
    setMessage('');
    setDateStr(getLocalDateInputValue(baseTime));
    setTimeStr(getLocalTimeInputValue(baseTime));
    setFormError(null);
  };

  const startEdit = (item: ScheduledMessage) => {
    setEditingId(item.id);
    setChannel(item.channel);
    setDeliveryMode(item.deliveryMode === 'cloud_api' ? 'cloud_api' : 'manual');
    setTemplateName(item.templateName ?? '');
    setTemplateLang(item.templateLang ?? 'en_US');
    if (item.channel === 'other' && item.appName) {
      setOtherAppName(item.appName);
    }
    setRecipientName(item.recipientName);
    setRecipientAddress(item.recipientAddress);
    setSubject(item.subject ?? '');
    setMessage(item.message);
    setDateStr(getLocalDateInputValue(item.scheduledFor));
    setTimeStr(getLocalTimeInputValue(item.scheduledFor));
    setFormError(null);
    setIsFormOpen(true);
  };

  const applyQuickTime = (mode: '10m' | '1h' | 'tomorrow9') => {
    const dt = new Date();
    if (mode === '10m') {
      dt.setTime(Date.now() + 10 * 60_000);
    } else if (mode === '1h') {
      dt.setTime(Date.now() + 60 * 60_000);
    } else {
      dt.setDate(dt.getDate() + 1);
      dt.setHours(9, 0, 0, 0);
    }
    setDateStr(getLocalDateInputValue(dt.getTime()));
    setTimeStr(getLocalTimeInputValue(dt.getTime()));
    setFormError(null);
  };

  const handleRequestNotifications = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const result = await Notification.requestPermission();
      setNotifPermission(result);
    } catch {
      // Ignore blocked permission requests
    }
  };

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // Ignore clipboard rejection
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const useCloudAutoSend = channel === 'whatsapp' && deliveryMode === 'cloud_api';
    const cleanMsg = message.trim();
    const cleanTemplate = templateName.trim().toLowerCase();

    if (!cleanMsg && !(useCloudAutoSend && cleanTemplate)) {
      setFormError(
        language === 'gu-IN'
          ? 'Pahila mokalvano message ke note lakho.'
          : language === 'hi-IN'
            ? 'पहले भेजने वाला संदेश या नोट लिखें।'
            : 'Please write the message or note to send.'
      );
      return;
    }

    if (useCloudAutoSend && !recipientAddress.trim()) {
      setFormError('Please enter the recipient WhatsApp phone number (e.g. 9876543210).');
      return;
    }

    if (useCloudAutoSend && !cloudStatus?.configured) {
      setFormError(
        'WhatsApp Cloud API is not connected yet. Add WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in Settings → Secrets, or switch to 1-Tap Alert.'
      );
      return;
    }

    const scheduledFor = combineLocalDateTime(dateStr, timeStr);
    if (!scheduledFor) {
      setFormError('Please select a valid date and time.');
      return;
    }

    const existing = editingId ? items.find((i) => i.id === editingId) : undefined;
    const savedItem: ScheduledMessage = {
      id: editingId || createScheduledId(),
      channel,
      appName:
        channel === 'other'
          ? otherAppName
          : channel === 'whatsapp'
            ? 'WhatsApp'
            : channel === 'sms'
              ? 'Messages'
              : 'Gmail',
      recipientName: recipientName.trim() || recipientAddress.trim() || (channel === 'other' ? otherAppName : 'Recipient'),
      recipientAddress: recipientAddress.trim(),
      subject: channel === 'email' && subject.trim() ? subject.trim() : undefined,
      message: cleanMsg,
      scheduledFor,
      createdAt: existing?.createdAt ?? Date.now(),
      status: 'pending',
      deliveryMode: useCloudAutoSend ? 'cloud_api' : 'manual',
      autoSendStatus: useCloudAutoSend ? 'queued' : undefined,
      serverJobId: useCloudAutoSend ? existing?.serverJobId : undefined,
      templateName: useCloudAutoSend && cleanTemplate ? cleanTemplate : undefined,
      templateLang: useCloudAutoSend && cleanTemplate ? templateLang.trim() || 'en_US' : undefined,
    };

    setIsSaving(true);
    setFormError(null);
    try {
      const result = await onSaveItem(savedItem);
      if (!result.ok) {
        setFormError(result.error || 'Could not save schedule.');
        return;
      }
      setActiveTab(!useCloudAutoSend && scheduledFor <= Date.now() ? 'due' : 'upcoming');
      resetForm();
      setIsFormOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const titleText =
    language === 'gu-IN'
      ? 'Scheduled Messages'
      : language === 'hi-IN'
        ? 'शेड्यूल किए गए संदेश'
        : 'Scheduled Messages';

  const subtitleText =
    language === 'gu-IN'
      ? 'Date ane time set kro, time par 1 tap ma send kro.'
      : language === 'hi-IN'
        ? 'तारीख व समय चुनें, समय पर 1 टैप में भेजें।'
        : 'Any app, date, time & message.';

  return (
    <div
      className="fixed inset-0 z-50 bg-[#040916]/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scheduled-messages-title"
      data-testid="scheduled-messages-modal"
    >
      <div className="w-full sm:max-w-lg max-h-[92dvh] rounded-t-3xl sm:rounded-3xl bg-[#0B152C] border border-[#D4AF37]/30 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#D4AF37]/16 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/35 flex items-center justify-center shrink-0">
              <CalendarClock className="w-4 h-4 text-[#E5C158]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="scheduled-messages-title"
                className="text-base font-bold text-[#F4DE96] truncate"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {titleText}
              </h2>
              <p className="text-[11px] text-[#94A3B8] leading-snug">{subtitleText}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close scheduled messages"
            className="min-h-[44px] min-w-[44px] -mr-2 rounded-xl text-[#CBD5E1] hover:text-white hover:bg-[#14274E] flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
          {/* Top action row */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                if (isFormOpen && editingId) {
                  resetForm();
                } else {
                  setIsFormOpen((prev) => !prev);
                }
              }}
              data-testid="toggle-schedule-form-btn"
              className="min-h-[40px] px-3.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-105"
            >
              {isFormOpen ? (
                <X className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Plus className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{isFormOpen ? 'Hide Form' : 'New Schedule'}</span>
            </button>

            {notifPermission === 'default' && (
              <button
                type="button"
                onClick={() => void handleRequestNotifications()}
                className="min-h-[40px] px-3 rounded-xl bg-[#13254B] border border-[#D4AF37]/35 text-[11px] font-semibold text-[#F4DE96] inline-flex items-center gap-1.5 hover:bg-[#1B3363]"
              >
                <Bell className="w-3.5 h-3.5 text-[#E5C158]" aria-hidden="true" />
                <span>Enable Alerts</span>
              </button>
            )}
            {notifPermission === 'granted' && (
              <span className="text-[11px] text-emerald-300 inline-flex items-center gap-1 px-2">
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                Alerts On
              </span>
            )}
          </div>

          {/* WhatsApp Background Auto-Send Status Card */}
          <div
            className={`p-3 rounded-2xl border space-y-2 ${
              cloudStatus?.configured
                ? 'bg-emerald-950/25 border-emerald-400/35'
                : 'bg-[#101C36] border-[#D4AF37]/28'
            }`}
            data-testid="whatsapp-cloud-status-card"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-bold text-[#F4DE96] flex items-center gap-1.5">
                  <MessageCircle className="w-3.5 h-3.5 text-[#E5C158] shrink-0" aria-hidden="true" />
                  <span>WhatsApp Background Auto-Send</span>
                </p>
                <p className="text-[11px] text-[#CBD5E1] leading-snug">
                  {cloudStatus?.configured
                    ? `Connected (Meta Cloud API ${cloudStatus.graphVersion}) · ${cloudStatus.queuedCount} queued · ${cloudStatus.sentCount} sent${cloudStatus.failedCount > 0 ? ` · ${cloudStatus.failedCount} failed` : ''}`
                    : 'Not connected yet — add Meta Cloud API secrets to send without opening the app.'}
                </p>
              </div>
              <span
                className={`shrink-0 px-2 py-0.5 rounded-lg text-[10px] font-bold whitespace-nowrap ${
                  cloudStatus?.configured
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                    : 'bg-amber-500/15 text-amber-200 border border-amber-400/35'
                }`}
              >
                {cloudStatus?.configured ? 'Ready' : 'Setup Needed'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCloudGuide((prev) => !prev)}
                className="min-h-[30px] px-2.5 rounded-lg bg-[#060D1F] border border-[#24396B] text-[11px] font-medium text-[#F4DE96] hover:border-[#E5C158]/60"
              >
                {showCloudGuide ? 'Hide Setup Guide' : 'Setup Guide'}
              </button>
              <button
                type="button"
                onClick={() => void onRefreshCloud()}
                disabled={isSyncingCloud}
                className="min-h-[30px] px-2.5 rounded-lg bg-[#060D1F] border border-[#24396B] text-[11px] font-medium text-[#CBD5E1] hover:text-[#F4DE96] disabled:opacity-50"
              >
                {isSyncingCloud ? 'Syncing...' : 'Sync Status'}
              </button>
            </div>

            {showCloudGuide && (
              <div className="pt-2 border-t border-[#D4AF37]/15 space-y-1.5 text-[11px] text-[#CBD5E1] leading-relaxed">
                <p>
                  To send WhatsApp automatically in the background via Meta&apos;s official{' '}
                  <strong className="text-[#F4DE96]">WhatsApp Business Cloud API</strong>, add these secrets in{' '}
                  <strong className="text-[#F4DE96]">Settings → Secrets</strong> (keys stay strictly on the server):
                </p>
                <ul className="list-disc pl-4 space-y-0.5 text-[#E2E8F0]">
                  <li>
                    <code className="text-[#F4DE96]">WHATSAPP_ACCESS_TOKEN</code> — Meta permanent/system user token
                  </li>
                  <li>
                    <code className="text-[#F4DE96]">WHATSAPP_PHONE_NUMBER_ID</code> — Business phone number ID
                  </li>
                  <li>
                    <code className="text-[#F4DE96]">SCHEDULER_CRON_SECRET</code> — Optional Bearer secret for 24/7 cron pings to{' '}
                    <code className="text-[#94A3B8]">/api/whatsapp/process-due</code>
                  </li>
                </ul>
                <p className="text-[10px] text-[#94A3B8]">
                  Outside Meta&apos;s 24-hour customer reply window, specify an approved Meta template name below.
                </p>
              </div>
            )}
          </div>

          {/* Create / Edit Form */}
          {isFormOpen && (
            <form
              onSubmit={(e) => void handleSubmit(e)}
              data-testid="schedule-message-form"
              className="p-4 rounded-2xl bg-[#060D1F] border border-[#D4AF37]/30 space-y-3"
            >
              {/* Channel selector */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#E5C158]">
                  App / Channel
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['whatsapp', 'sms', 'email', 'other'] as const).map((key) => {
                    const selected = channel === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setChannel(key)}
                        className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors ${
                          selected
                            ? 'bg-[#D4AF37] border-[#E5C158] text-[#060D1F]'
                            : 'bg-[#0C1730] border-[#1E325D] text-[#CBD5E1] hover:text-[#F4DE96]'
                        }`}
                      >
                        {CHANNEL_META[key].shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {channel === 'other' && (
                <div className="flex flex-wrap gap-1.5">
                  {OTHER_APP_OPTIONS.map((app) => (
                    <button
                      key={app}
                      type="button"
                      onClick={() => setOtherAppName(app)}
                      className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-medium ${
                        otherAppName === app
                          ? 'bg-[#1D3568] border-[#E5C158] text-[#F4DE96]'
                          : 'bg-[#0C1730] border-[#1E325D] text-[#94A3B8]'
                      }`}
                    >
                      {app}
                    </button>
                  ))}
                </div>
              )}

              {/* Saved Contact Chips */}
              {contacts.length > 0 && (channel === 'whatsapp' || channel === 'sms') && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {contacts.slice(0, 8).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setRecipientName(c.name);
                        setRecipientAddress(c.phone);
                      }}
                      className="min-h-[30px] px-2.5 rounded-lg bg-[#0D1A37] border border-[#24396B] hover:border-[#D4AF37]/50 text-[11px] text-[#F4DE96] whitespace-nowrap shrink-0"
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              )}

              {/* Recipient inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="Name / Title (e.g. Ramesh)"
                  className="min-h-[42px] px-3 rounded-xl bg-[#0C1730] border border-[#24396B] text-xs text-[#F4F6FA] placeholder-[#64748B] focus:outline-none focus:border-[#E5C158]"
                />
                <input
                  type={channel === 'email' ? 'email' : 'text'}
                  inputMode={channel === 'email' ? 'email' : 'tel'}
                  value={recipientAddress}
                  onChange={(e) => setRecipientAddress(e.target.value)}
                  placeholder={
                    channel === 'email'
                      ? 'email@example.com'
                      : channel === 'other'
                        ? 'Username / optional'
                        : 'Phone number (9876543210)'
                  }
                  className="min-h-[42px] px-3 rounded-xl bg-[#0C1730] border border-[#24396B] text-xs text-[#F4F6FA] placeholder-[#64748B] focus:outline-none focus:border-[#E5C158]"
                />
              </div>

              {channel === 'whatsapp' && (
                <div className="space-y-2 pt-0.5">
                  <p className="text-[10px] uppercase tracking-wider text-[#94A3B8]">
                    Delivery Mode
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDeliveryMode('manual');
                        setFormError(null);
                      }}
                      className={`min-h-[38px] px-2.5 rounded-xl border text-[11px] font-semibold transition-colors ${
                        deliveryMode === 'manual'
                          ? 'bg-[#1D3568] border-[#E5C158] text-[#F4DE96]'
                          : 'bg-[#0C1730] border-[#1E325D] text-[#94A3B8]'
                      }`}
                    >
                      1-Tap Alert
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeliveryMode('cloud_api');
                        setFormError(null);
                      }}
                      data-testid="delivery-mode-cloud-btn"
                      className={`min-h-[38px] px-2.5 rounded-xl border text-[11px] font-semibold transition-colors ${
                        deliveryMode === 'cloud_api'
                          ? 'bg-[#D4AF37] border-[#E5C158] text-[#060D1F]'
                          : 'bg-[#0C1730] border-[#1E325D] text-[#94A3B8]'
                      }`}
                    >
                      Auto-Send (Cloud)
                    </button>
                  </div>

                  {deliveryMode === 'cloud_api' && (
                    <div className="space-y-2 p-2.5 rounded-xl bg-[#0C1730] border border-[#24396B]">
                      {!cloudStatus?.configured && (
                        <p className="text-[11px] text-amber-200 leading-snug">
                          Add WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in Settings → Secrets to activate background sending.
                        </p>
                      )}
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={templateName}
                          onChange={(e) => setTemplateName(e.target.value)}
                          placeholder="Template name (optional)"
                          className="col-span-2 min-h-[36px] px-2.5 rounded-lg bg-[#060D1F] border border-[#24396B] text-[11px] text-[#F4F6FA] placeholder-[#64748B] focus:outline-none focus:border-[#E5C158]"
                        />
                        <input
                          type="text"
                          value={templateLang}
                          onChange={(e) => setTemplateLang(e.target.value)}
                          placeholder="en_US"
                          className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1F] border border-[#24396B] text-[11px] text-[#F4F6FA] placeholder-[#64748B] focus:outline-none focus:border-[#E5C158]"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {channel === 'email' && (
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Email subject (optional)"
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#0C1730] border border-[#24396B] text-xs text-[#F4F6FA] placeholder-[#64748B] focus:outline-none focus:border-[#E5C158]"
                />
              )}

              {/* Date & Time pickers */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label htmlFor="schedule-date" className="block text-[10px] uppercase tracking-wider text-[#94A3B8]">
                    Date
                  </label>
                  <input
                    id="schedule-date"
                    type="date"
                    value={dateStr}
                    onChange={(e) => setDateStr(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#0C1730] border border-[#24396B] text-xs text-[#F4F6FA] focus:outline-none focus:border-[#E5C158]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="schedule-time" className="block text-[10px] uppercase tracking-wider text-[#94A3B8]">
                    Time
                  </label>
                  <input
                    id="schedule-time"
                    type="time"
                    value={timeStr}
                    onChange={(e) => setTimeStr(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#0C1730] border border-[#24396B] text-xs text-[#F4F6FA] focus:outline-none focus:border-[#E5C158]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => applyQuickTime('10m')}
                  className="min-h-[30px] px-2.5 rounded-lg bg-[#0D1A37] border border-[#1E325D] hover:border-[#D4AF37]/45 text-[11px] text-[#CBD5E1]"
                >
                  +10 min
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickTime('1h')}
                  className="min-h-[30px] px-2.5 rounded-lg bg-[#0D1A37] border border-[#1E325D] hover:border-[#D4AF37]/45 text-[11px] text-[#CBD5E1]"
                >
                  +1 hour
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickTime('tomorrow9')}
                  className="min-h-[30px] px-2.5 rounded-lg bg-[#0D1A37] border border-[#1E325D] hover:border-[#D4AF37]/45 text-[11px] text-[#CBD5E1]"
                >
                  Tomorrow 9 AM
                </button>
              </div>

              {/* Message / Note */}
              <textarea
                rows={3}
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="Write the message or note to send at this time..."
                data-testid="schedule-message-input"
                className="w-full px-3 py-2.5 rounded-xl bg-[#0C1730] border border-[#24396B] text-xs text-[#F4F6FA] placeholder-[#64748B] focus:outline-none focus:border-[#E5C158] resize-y"
              />

              {formError && (
                <p role="alert" className="text-xs text-rose-200 bg-rose-950/40 border border-rose-400/35 rounded-xl px-3 py-2">
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                {editingId && (
                  <button
                    type="button"
                    onClick={() => {
                      resetForm();
                      setIsFormOpen(false);
                    }}
                    className="min-h-[40px] px-3 rounded-xl border border-[#24396B] text-xs text-[#CBD5E1]"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={isSaving}
                  data-testid="save-schedule-btn"
                  className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-xs font-bold hover:brightness-105 disabled:opacity-50"
                >
                  {isSaving
                    ? 'Saving...'
                    : editingId
                      ? 'Update Schedule'
                      : channel === 'whatsapp' && deliveryMode === 'cloud_api'
                        ? 'Queue Auto-Send'
                        : 'Save Schedule'}
                </button>
              </div>
            </form>
          )}

          {/* Filter Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#060D1F] border border-[#1E325D]">
            {[
              { id: 'upcoming' as const, label: 'Upcoming', count: upcomingItems.length },
              { id: 'due' as const, label: 'Due Now', count: dueItems.length },
              { id: 'sent' as const, label: 'Sent', count: sentItems.length },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                  activeTab === tab.id
                    ? 'bg-[#D4AF37] text-[#060D1F]'
                    : 'text-[#94A3B8] hover:text-[#F4DE96]'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>

          {/* Schedule Cards List */}
          {visibleList.length === 0 ? (
            <div className="p-6 rounded-2xl bg-[#060D1F] border border-[#1E325D] text-center space-y-1.5">
              <p className="text-sm text-[#E2E8F0]">
                {activeTab === 'due'
                  ? 'No messages due right now'
                  : activeTab === 'sent'
                    ? 'No sent schedules yet'
                    : 'No upcoming scheduled messages'}
              </p>
              <p className="text-[11px] text-[#94A3B8]">
                Say &ldquo;Kale savare 9 vage Ramesh ne WhatsApp msg Good Morning&rdquo; or tap New Schedule above.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5" data-testid="scheduled-messages-list">
              {visibleList.map((item) => {
                const Icon = getChannelIcon(item.channel);
                const meta = CHANNEL_META[item.channel];
                const isDue = isScheduledMessageDue(item, nowTs);
                return (
                  <div
                    key={item.id}
                    className={`p-3.5 rounded-2xl border space-y-2.5 ${
                      isDue
                        ? 'bg-[#1D1508] border-[#E5C158]/55'
                        : 'bg-[#060D1F] border-[#1E325D]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <div className="w-8 h-8 rounded-lg bg-[#13254B] border border-[#D4AF37]/30 flex items-center justify-center shrink-0 mt-0.5">
                          <Icon className="w-4 h-4 text-[#E5C158]" aria-hidden="true" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-[#F4DE96] truncate">
                            {item.appName || meta.shortLabel} → {item.recipientName || item.recipientAddress}
                          </p>
                          <p className="text-[11px] text-[#94A3B8]">
                            {formatScheduledDateTime(item.scheduledFor)}
                            {item.status === 'pending' && (
                              <span className={isDue ? ' text-amber-300 font-semibold' : ' text-[#CBD5E1]'}>
                                {' '}· {formatScheduledCountdown(item.scheduledFor, nowTs)}
                              </span>
                            )}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onDeleteItem(item.id)}
                        aria-label={`Delete schedule for ${item.recipientName}`}
                        className="min-h-[34px] min-w-[34px] rounded-lg text-[#94A3B8] hover:text-rose-300 hover:bg-rose-950/30 flex items-center justify-center shrink-0"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>

                    <p className="text-xs text-[#E2E8F0] leading-relaxed whitespace-pre-wrap break-words bg-[#0C1730] border border-[#1E325D] rounded-xl px-3 py-2">
                      {item.message}
                    </p>

                    {item.deliveryMode === 'cloud_api' && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span
                          className={`px-2 py-0.5 rounded-lg border font-semibold ${
                            item.autoSendStatus === 'sent'
                              ? 'bg-emerald-950/40 border-emerald-400/35 text-emerald-200'
                              : item.autoSendStatus === 'failed'
                                ? 'bg-rose-950/40 border-rose-400/35 text-rose-200'
                                : 'bg-[#13254B] border-[#D4AF37]/35 text-[#F4DE96]'
                          }`}
                        >
                          {item.autoSendStatus === 'sent'
                            ? 'Auto-Sent via Cloud API'
                            : item.autoSendStatus === 'failed'
                              ? 'Auto-Send Failed'
                              : item.autoSendStatus === 'sending'
                                ? 'Sending...'
                                : 'Cloud Auto-Send Queued'}
                        </span>
                        {item.templateName && (
                          <span className="text-[#94A3B8]">Template: {item.templateName}</span>
                        )}
                      </div>
                    )}
                    {item.autoSendError && (
                      <p className="text-[11px] text-rose-200 bg-rose-950/35 border border-rose-400/30 rounded-lg px-2.5 py-1.5 leading-snug">
                        {item.autoSendError}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.deliveryMode === 'cloud_api' && item.autoSendStatus === 'failed' && item.serverJobId && (
                        <button
                          type="button"
                          onClick={() => void onRetryCloudJob(item)}
                          className="min-h-[34px] px-3 rounded-lg bg-amber-500/20 border border-amber-400/45 text-[#F4DE96] text-[11px] font-semibold"
                        >
                          Retry Auto-Send
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onSendNow(item)}
                        className="min-h-[34px] px-3 rounded-lg bg-[#D4AF37] text-[#060D1F] text-[11px] font-bold inline-flex items-center gap-1 hover:brightness-105"
                      >
                        <span>{meta.actionLabel}</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleCopyText(item.id, item.message)}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#0D1A37] border border-[#24396B] text-[11px] text-[#CBD5E1] inline-flex items-center gap-1"
                      >
                        {copiedId === item.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-300" aria-hidden="true" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" aria-hidden="true" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>

                      {item.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => onSnoozeItem(item.id, 10)}
                            className="min-h-[34px] px-2.5 rounded-lg bg-[#0D1A37] border border-[#24396B] text-[11px] text-[#F4DE96]"
                          >
                            +10m
                          </button>
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            className="min-h-[34px] px-2.5 rounded-lg bg-[#0D1A37] border border-[#24396B] text-[11px] text-[#CBD5E1]"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => onMarkSent(item.id)}
                            className="min-h-[34px] px-2.5 rounded-lg bg-emerald-950/35 border border-emerald-400/35 text-[11px] text-emerald-200"
                          >
                            Mark Sent
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <p className="text-[11px] text-[#94A3B8] leading-relaxed">
            For background auto-send without opening the app, connect WhatsApp Business Cloud API secrets on the server. Without those secrets, schedules work locally as exact-time 1-tap alerts.
          </p>
        </div>
      </div>
    </div>
  );
}
