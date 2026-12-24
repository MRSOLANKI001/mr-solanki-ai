import type {
  AssistantAction,
  SavedContact,
  ScheduledChannel,
  ScheduledMessage,
  VoiceLanguage,
} from '../types/chat.ts';
import {
  buildAndroidIntentUrl,
  findAppEntry,
  findContactByQuery,
  formatWhatsAppDigits,
  normalizePhoneNumber,
} from './assistantActions.ts';

export const CHANNEL_META: Record<
  ScheduledChannel,
  { label: string; shortLabel: string; actionLabel: string }
> = {
  whatsapp: {
    label: 'WhatsApp',
    shortLabel: 'WhatsApp',
    actionLabel: 'Send on WhatsApp',
  },
  sms: {
    label: 'SMS / Text',
    shortLabel: 'SMS',
    actionLabel: 'Send SMS',
  },
  email: {
    label: 'Email',
    shortLabel: 'Email',
    actionLabel: 'Send Email',
  },
  other: {
    label: 'Other App',
    shortLabel: 'App Note',
    actionLabel: 'Copy & Open',
  },
};

export function createScheduledId(): string {
  return `sched_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getLocalDateInputValue(timestamp: number): string {
  const d = new Date(timestamp);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getLocalTimeInputValue(timestamp: number): string {
  const d = new Date(timestamp);
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function combineLocalDateTime(dateStr: string, timeStr: string): number | null {
  const dateMatch = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const timeMatch = timeStr.trim().match(/^(\d{2}):(\d{2})$/);
  if (!dateMatch || !timeMatch) return null;
  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) {
    return null;
  }
  const dt = new Date(year, month - 1, day, hour, minute, 0, 0);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.getTime();
}

export function isScheduledMessageDue(item: ScheduledMessage, now: number = Date.now()): boolean {
  return item.status === 'pending' && item.scheduledFor <= now;
}

export function formatScheduledDateTime(timestamp: number): string {
  const dt = new Date(timestamp);
  const now = new Date();
  const sameDay =
    dt.getFullYear() === now.getFullYear() &&
    dt.getMonth() === now.getMonth() &&
    dt.getDate() === now.getDate();

  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const isTomorrow =
    dt.getFullYear() === tomorrow.getFullYear() &&
    dt.getMonth() === tomorrow.getMonth() &&
    dt.getDate() === tomorrow.getDate();

  const timePart = dt.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });

  if (sameDay) return `Today · ${timePart}`;
  if (isTomorrow) return `Tomorrow · ${timePart}`;

  const datePart = dt.toLocaleDateString([], {
    day: 'numeric',
    month: 'short',
    ...(dt.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  });
  return `${datePart} · ${timePart}`;
}

export function formatScheduledCountdown(timestamp: number, now: number = Date.now()): string {
  const diffMs = timestamp - now;
  if (diffMs <= 0) return 'Due Now';
  const totalMinutes = Math.ceil(diffMs / 60_000);
  if (totalMinutes < 60) {
    return `In ${totalMinutes}m`;
  }
  const totalHours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (totalHours < 24) {
    return mins > 0 ? `In ${totalHours}h ${mins}m` : `In ${totalHours}h`;
  }
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  return hours > 0 ? `In ${days}d ${hours}h` : `In ${days}d`;
}

export function buildScheduledLaunchAction(item: ScheduledMessage): AssistantAction {
  const msg = item.message.trim();
  const displayName = item.recipientName.trim() || item.recipientAddress.trim() || 'Recipient';

  if (item.channel === 'whatsapp') {
    const waDigits = formatWhatsAppDigits(item.recipientAddress);
    const query = msg ? `?text=${encodeURIComponent(msg)}` : '';
    const webUrl = waDigits.length >= 7 ? `https://wa.me/${waDigits}${query}` : `https://wa.me/${query}`;
    return {
      type: 'send_whatsapp',
      label: `WhatsApp ${displayName}`,
      subtitle: msg || formatScheduledDateTime(item.scheduledFor),
      targetUrl: webUrl,
      androidIntentUrl: buildAndroidIntentUrl(webUrl, 'com.whatsapp'),
      openInNewTab: true,
      contactName: item.recipientName || undefined,
      phoneNumber: waDigits ? normalizePhoneNumber(item.recipientAddress) : undefined,
      messageText: msg,
    };
  }

  if (item.channel === 'sms') {
    const cleanPhone = normalizePhoneNumber(item.recipientAddress);
    const bodyParam = msg ? `?body=${encodeURIComponent(msg)}` : '';
    const targetUrl = cleanPhone ? `sms:${cleanPhone}${bodyParam}` : `sms:${bodyParam}`;
    return {
      type: 'send_sms',
      label: `SMS ${displayName}`,
      subtitle: msg || formatScheduledDateTime(item.scheduledFor),
      targetUrl,
      openInNewTab: false,
      contactName: item.recipientName || undefined,
      phoneNumber: cleanPhone || undefined,
      messageText: msg,
    };
  }

  if (item.channel === 'email') {
    const to = encodeURIComponent(item.recipientAddress.trim());
    const params = new URLSearchParams();
    if (item.subject?.trim()) params.set('subject', item.subject.trim());
    if (msg) params.set('body', msg);
    const qs = params.toString();
    return {
      type: 'send_email',
      label: `Email ${displayName}`,
      subtitle: item.subject || msg || formatScheduledDateTime(item.scheduledFor),
      targetUrl: `mailto:${to}${qs ? `?${qs}` : ''}`,
      openInNewTab: false,
      contactName: item.recipientName || undefined,
      emailAddress: item.recipientAddress.trim() || undefined,
      emailSubject: item.subject?.trim() || undefined,
      messageText: msg,
    };
  }

  const matchedApp = item.appName ? findAppEntry(item.appName) : null;
  const targetUrl = matchedApp?.url || undefined;
  return {
    type: 'open_app',
    label: matchedApp ? `Open ${matchedApp.name}` : item.appName ? `Open ${item.appName}` : 'Copy Message',
    subtitle: msg || formatScheduledDateTime(item.scheduledFor),
    targetUrl,
    androidIntentUrl:
      matchedApp && targetUrl
        ? buildAndroidIntentUrl(
            targetUrl,
            matchedApp.androidPackage,
            matchedApp.androidScheme,
            matchedApp.androidHost
          )
        : undefined,
    openInNewTab: Boolean(targetUrl),
    messageText: msg,
  };
}

export function sanitizeStoredScheduledMessages(raw: unknown): ScheduledMessage[] {
  if (!Array.isArray(raw)) return [];
  const valid: ScheduledMessage[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    if (
      typeof item.id !== 'string' ||
      typeof item.message !== 'string' ||
      typeof item.scheduledFor !== 'number' ||
      !Number.isFinite(item.scheduledFor)
    ) {
      continue;
    }
    const channel: ScheduledChannel =
      item.channel === 'whatsapp' ||
      item.channel === 'sms' ||
      item.channel === 'email' ||
      item.channel === 'other'
        ? item.channel
        : 'whatsapp';
    const status = item.status === 'sent' ? 'sent' : 'pending';
    const deliveryMode = item.deliveryMode === 'cloud_api' ? 'cloud_api' : 'manual';
    const autoSendStatus =
      item.autoSendStatus === 'queued' ||
      item.autoSendStatus === 'sending' ||
      item.autoSendStatus === 'sent' ||
      item.autoSendStatus === 'failed'
        ? item.autoSendStatus
        : undefined;
    valid.push({
      id: item.id,
      channel,
      appName: typeof item.appName === 'string' && item.appName.trim() ? item.appName.trim().slice(0, 40) : undefined,
      recipientName: typeof item.recipientName === 'string' ? item.recipientName.trim().slice(0, 80) : '',
      recipientAddress: typeof item.recipientAddress === 'string' ? item.recipientAddress.trim().slice(0, 120) : '',
      subject: typeof item.subject === 'string' && item.subject.trim() ? item.subject.trim().slice(0, 120) : undefined,
      message: item.message.trim().slice(0, 1500),
      scheduledFor: item.scheduledFor,
      createdAt: typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) ? item.createdAt : Date.now(),
      status,
      sentAt: typeof item.sentAt === 'number' && Number.isFinite(item.sentAt) ? item.sentAt : undefined,
      notifiedAt: typeof item.notifiedAt === 'number' && Number.isFinite(item.notifiedAt) ? item.notifiedAt : undefined,
      deliveryMode,
      autoSendStatus,
      serverJobId: typeof item.serverJobId === 'string' && item.serverJobId.trim() ? item.serverJobId.trim().slice(0, 80) : undefined,
      autoSendError: typeof item.autoSendError === 'string' && item.autoSendError.trim() ? item.autoSendError.trim().slice(0, 240) : undefined,
      templateName: typeof item.templateName === 'string' && item.templateName.trim() ? item.templateName.trim().slice(0, 120) : undefined,
      templateLang: typeof item.templateLang === 'string' && item.templateLang.trim() ? item.templateLang.trim().slice(0, 16) : undefined,
      providerMessageId: typeof item.providerMessageId === 'string' && item.providerMessageId.trim() ? item.providerMessageId.trim().slice(0, 120) : undefined,
    });
  }
  return valid.sort((a, b) => a.scheduledFor - b.scheduledFor).slice(0, 100);
}

const MONTH_INDEX: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

function applyTimePeriod(hour: number, text: string): number {
  let h = hour;
  const isPm =
    /\b(?:pm|p\.m\.|bapore|bapor|sanje|sanj|ratre|rate|ratri|night|evening|afternoon|shaam|sham|raat)\b/i.test(
      text
    ) || /(?:બપોર|સાંજ|રાત્રે|રાતે|दोपहर|शाम|रात)/i.test(text);
  const isAm =
    /\b(?:am|a\.m\.|savare|savar|subah|morning)\b/i.test(text) || /(?:સવારે|સવાર|सुबह)/i.test(text);

  if (isPm && h >= 1 && h <= 11) {
    h += 12;
  } else if (isAm && h === 12) {
    h = 0;
  }
  return h;
}

const SCHEDULE_INTENT_RE =
  /(?:schedule|remind(?:er)?\s+to\s+send|\btomorrow\b|\btonight\b|\bparso\b|\bkal\b|send\s+(?:later|tomorrow|today|at\s+\d|on\s+\d|in\s+\d)|\bin\s+\d{1,3}\s*(?:seconds?|secs?|minutes?|mins?|hours?|hrs?|days?)\b|\b\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)\b|\b\d{1,2}\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b|\bkale\b|avti\s*kale|\baaje\b|pachi|bad\s+me|\bvage\b|\bvagye\b|\bbaje\b|\bdate\b|\btarikh\b|કાલે|આજે|પછી|વાગે|બજે|તારીખ|कल|आज|बाद|बजे|तारीख)/i;

const MESSAGE_CHANNEL_INTENT_RE =
  /(?:whatsapp|watsapp|sms|text|message|massage|msg|mail|email|gmail|telegram|instagram|insta|વોટ્સએપ|વ્હોટ્સએપ|મેસેજ|ઈમેલ|ટેલિગ્રામ|ઇન્સ્ટા|व्हाट्सएप|मैसेज|संदेश|ईमेल|टेलीग्राम|इंस्टा)/i;

export function looksLikeScheduleMessageCommand(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 360) return false;
  return SCHEDULE_INTENT_RE.test(trimmed) && MESSAGE_CHANNEL_INTENT_RE.test(trimmed);
}

function parseScheduledTime(input: string, now: number): { timestamp: number; remaining: string } | null {
  let working = input;
  const base = new Date(now);

  // 1. Relative offset: "5 minute pachi", "in 2 hours", "10 min bad", "5 મિનિટ પછી"
  const relPatterns = [
    /\bin\s+(\d{1,3})\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?|days?)\b/i,
    /(\d{1,3})\s*(seconds?|secs?|minutes?|mins?|minute|kalak|hours?|hrs?|divas|days?|મિનિટ|કલાક|દિવસ|मिनट|घंटे|घंटा|दिन)\s*(?:pachi|baad|bad|later|પછી|બાદ|बाद)/i,
  ];
  for (const re of relPatterns) {
    const m = working.match(re);
    if (m) {
      const amount = Number(m[1]);
      const unit = (m[2] || '').toLowerCase();
      if (!Number.isFinite(amount) || amount <= 0) continue;
      let ms = 60_000;
      if (/^(?:sec)/.test(unit)) ms = 1_000;
      else if (/^(?:hour|hr|kalak|કલાક|घंट)/.test(unit)) ms = 3_600_000;
      else if (/^(?:day|divas|દિવસ|दिन)/.test(unit)) ms = 86_400_000;
      working = working.replace(m[0], ' ').replace(/\s+/g, ' ').trim();
      return { timestamp: now + amount * ms, remaining: working };
    }
  }

  let dayOffset: number | null = null;
  let explicitYear = base.getFullYear();
  let explicitMonth: number | null = null;
  let explicitDay: number | null = null;

  // 2. Explicit date: "25 Dec", "25 December", "25/12", "2026-12-25"
  const isoDate = working.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (isoDate) {
    explicitYear = Number(isoDate[1]);
    explicitMonth = Number(isoDate[2]) - 1;
    explicitDay = Number(isoDate[3]);
    working = working.replace(isoDate[0], ' ');
  } else {
    const slashDate = working.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/);
    if (slashDate) {
      explicitDay = Number(slashDate[1]);
      explicitMonth = Number(slashDate[2]) - 1;
      if (slashDate[3]) {
        const y = Number(slashDate[3]);
        explicitYear = y < 100 ? 2000 + y : y;
      }
      working = working.replace(slashDate[0], ' ');
    } else {
      const monthNameDate = working.match(
        /\b(\d{1,2})\s*(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i
      );
      if (monthNameDate) {
        explicitDay = Number(monthNameDate[1]);
        explicitMonth = MONTH_INDEX[monthNameDate[2].toLowerCase()] ?? null;
        working = working.replace(monthNameDate[0], ' ');
      }
    }
  }

  if (explicitMonth === null) {
    if (/(?:\btomorrow\b|\bkale\b|\bavti\s*kale\b|કાલે|आने\s*वाले\s*कल|\bkal\b|कल)/i.test(working)) {
      dayOffset = 1;
      working = working.replace(/(?:\btomorrow\b|\bkale\b|\bavti\s*kale\b|કાલે|\bkal\b|कल)/gi, ' ');
    } else if (/(?:\bparso\b|\bparam\s*divse\b|પરમ\s*દિવસે|परसों)/i.test(working)) {
      dayOffset = 2;
      working = working.replace(/(?:\bparso\b|\bparam\s*divse\b|પરમ\s*દિવસે|परसों)/gi, ' ');
    } else if (/(?:\btoday\b|\baaje\b|\baaj\b|આજે|आज)/i.test(working)) {
      dayOffset = 0;
      working = working.replace(/(?:\btoday\b|\baaje\b|\baaj\b|આજે|आज)/gi, ' ');
    }
  }

  // 3. Time extraction: "9:30 AM", "at 7pm", "9 vage", "8:30 વાગે", "14:00"
  let hour: number | null = null;
  let minute = 0;

  const periodRegex =
    /(?<!good\s)(?:savare|savar|bapore|bapor|sanje|sanj|ratre|rate|ratri|morning|afternoon|evening|night|subah|shaam|sham|raat|સવારે|સવાર|બપોરે|બપોર|સાંજે|સાંજ|રાત્રે|રાતે|सुबह|दोपहर|शाम|रात)/i;
  const periodMatch = working.match(periodRegex);
  const periodHint = periodMatch ? periodMatch[0] : '';

  const timeWithAmPm = working.match(/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)\b/i);
  const timeWithColon = working.match(/\b(?:at\s+)?(\d{1,2}):(\d{2})\b/i);
  const timeWithIndic = working.match(
    /\b(\d{1,2})(?::(\d{2}))?\s*(?:vage|vagye|baje|vaage|વાગે|વાગ્યે|बजे)\b/i
  );
  const timeWithAt = working.match(/\bat\s+(\d{1,2})\b/i);

  if (timeWithAmPm) {
    hour = Number(timeWithAmPm[1]);
    minute = timeWithAmPm[2] ? Number(timeWithAmPm[2]) : 0;
    hour = applyTimePeriod(hour, timeWithAmPm[3]);
    working = working.replace(timeWithAmPm[0], ' ');
  } else if (timeWithIndic) {
    hour = Number(timeWithIndic[1]);
    minute = timeWithIndic[2] ? Number(timeWithIndic[2]) : 0;
    hour = applyTimePeriod(hour, periodHint);
    working = working.replace(timeWithIndic[0], ' ');
  } else if (timeWithColon) {
    hour = Number(timeWithColon[1]);
    minute = Number(timeWithColon[2]);
    hour = applyTimePeriod(hour, periodHint);
    working = working.replace(timeWithColon[0], ' ');
  } else if (timeWithAt) {
    hour = Number(timeWithAt[1]);
    minute = 0;
    hour = applyTimePeriod(hour, periodHint);
    working = working.replace(timeWithAt[0], ' ');
  }

  if (periodHint) {
    working = working.replace(periodRegex, ' ');
  }

  if (hour === null && explicitMonth === null && dayOffset === null) {
    return null;
  }

  const target = new Date(now);
  if (explicitMonth !== null && explicitDay !== null) {
    target.setFullYear(explicitYear, explicitMonth, explicitDay);
  } else if (dayOffset !== null) {
    target.setDate(base.getDate() + dayOffset);
  }

  if (hour !== null) {
    if (hour > 23 || minute > 59) return null;
    target.setHours(hour, minute, 0, 0);
    // If no explicit day was mentioned and the time already passed today, schedule for tomorrow
    if (explicitMonth === null && dayOffset === null && target.getTime() <= now) {
      target.setDate(target.getDate() + 1);
    }
  } else {
    // Date given without time: default to 9:00 AM
    target.setHours(9, 0, 0, 0);
  }

  if (explicitMonth !== null && target.getTime() <= now && !/\b20\d{2}\b/.test(input)) {
    target.setFullYear(target.getFullYear() + 1);
  }

  return {
    timestamp: target.getTime(),
    remaining: working.replace(/\s+/g, ' ').trim(),
  };
}

function detectChannel(text: string): { channel: ScheduledChannel; appName?: string } {
  if (/(?:whatsapp|watsapp|whatsap|wp|વોટ્સએપ|વ્હોટ્સએપ|व्हाट्सएप)/i.test(text)) {
    return { channel: 'whatsapp', appName: 'WhatsApp' };
  }
  if (/(?:email|gmail|mail|ઈમેલ|જીમેલ|ईमेल|जीमेल)/i.test(text)) {
    return { channel: 'email', appName: 'Gmail' };
  }
  if (/(?:instagram|insta|ઇન્સ્ટા|ઈન્સ્ટા|इंस्टा)/i.test(text)) {
    return { channel: 'other', appName: 'Instagram' };
  }
  if (/(?:telegram|ટેલિગ્રામ|टेलीग्राम)/i.test(text)) {
    return { channel: 'other', appName: 'Telegram' };
  }
  if (/(?:sms|text|message|massage|msg|મેસેજ|मैसेज|संदेश)/i.test(text)) {
    return { channel: 'sms', appName: 'Messages' };
  }
  return { channel: 'whatsapp', appName: 'WhatsApp' };
}

export function parseScheduledMessageCommand(
  rawInput: string,
  contacts: readonly SavedContact[],
  language: VoiceLanguage,
  now: number = Date.now()
): { item: ScheduledMessage; reply: string; action: AssistantAction } | null {
  if (!looksLikeScheduleMessageCommand(rawInput)) {
    return null;
  }

  const parsedTime = parseScheduledTime(rawInput.trim(), now);
  if (!parsedTime) {
    return null;
  }

  const { channel, appName } = detectChannel(rawInput);
  const cleaned = parsedTime.remaining
    .replace(/^(?:please|plz|bhai|bro|schedule|remind(?:\s+me)?\s+to|set\s+reminder\s+to)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  let recipientRaw = '';
  let messageText = '';

  const emailMatch = cleaned.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);

  // Pattern A (Gujarati / Hindi): "<Recipient> ne/ko whatsapp message send krjo <Body>"
  const indicMatch = cleaned.match(
    /^(.+?)\s+(?:ne|ko|ને|को)\s+(?:(?:whatsapp|watsapp|sms|text|email|gmail|mail|instagram|insta|telegram|વોટ્સએપ|વ્હોટ્સએપ|મેસેજ|ઈમેલ|ટેલિગ્રામ|ઇન્સ્ટા|व्हाट्सएप|मैसेज|संदेश|ईमेल)\s*)*(?:message|massage|msg|sms|mail|મેસેજ|मैसेज|संदेश)?\s*(?:send|moklo|mokljo|bhej|bhejo|kar|kr|kro|karo|karjo|krjo|મોકલો|મોકલજો|કરજો|भेजो|भेजना|करना)?(?:\s*[:\-]\s*|\s+(?:ke|ki|કે|कि)\s+|\s+)(.+)?$/i
  );

  // Pattern B (English): require explicit "to <Recipient>" so Indic phrases like "9876543210 ne WhatsApp message Hello bhai" never collide
  const enMatch = cleaned.match(
    /(?:send\s+)?(?:a\s+)?(?:whatsapp|sms|text|email|mail|telegram|instagram)?\s*(?:message|msg|text|mail|email)?\s+to\s+([^\s,:]+(?:\s+[^\s,:]+)?)(?:\s+(?:saying|that|msg|message|text)\s+|\s*[:\-]\s*)(.+)$/i
  );

  if (indicMatch && indicMatch[1]) {
    recipientRaw = indicMatch[1].replace(/^(?:on\s+|par\s+|ma\s+)/i, '').trim();
    messageText = (indicMatch[2] || '').trim();
  } else if (enMatch && enMatch[1] && enMatch[2]) {
    recipientRaw = enMatch[1].trim();
    messageText = enMatch[2].trim();
  } else if (emailMatch) {
    recipientRaw = emailMatch[0];
    messageText = cleaned.replace(emailMatch[0], '').trim();
  } else {
    const phoneMatch = cleaned.match(/\+?\d[\d\s-]{6,14}\d/);
    if (phoneMatch) {
      recipientRaw = phoneMatch[0].trim();
      messageText = cleaned
        .replace(phoneMatch[0], '')
        .replace(
          /\b(?:send|schedule|whatsapp|sms|text|message|massage|msg|to|ne|ko|moklo|bhejo|krjo|karjo|kar|kro|karo|on|par|in)\b/gi,
          ' '
        )
        .replace(/\s+/g, ' ')
        .trim();
    }
  }

  recipientRaw = recipientRaw
    .replace(/^(?:send|schedule|whatsapp|sms|email|gmail|message|massage|msg|to|on|in|for|at)\s+/i, '')
    .replace(/\s+(?:on|par|ne|ko|in|at)$/i, '')
    .trim();

  messageText = messageText
    .replace(/^(?:send|moklo|mokljo|bhejo|karjo|krjo|saying|that|:|-|ke|ki|કે|कि)\s+/i, '')
    .replace(/^["'“”]+|["'“”]+$/g, '')
    .trim();

  if (!messageText && !recipientRaw) {
    return null;
  }

  const matchedContact = recipientRaw ? findContactByQuery(recipientRaw, contacts) : null;
  const isRawPhone = /^\+?[\d\s-]{7,16}$/.test(recipientRaw);
  const recipientAddress = matchedContact
    ? matchedContact.phone
    : emailMatch
      ? emailMatch[0]
      : isRawPhone
        ? normalizePhoneNumber(recipientRaw)
        : '';

  const recipientName = matchedContact
    ? matchedContact.name
    : recipientRaw || (channel === 'email' ? recipientAddress : 'Note');

  const item: ScheduledMessage = {
    id: createScheduledId(),
    channel,
    appName,
    recipientName,
    recipientAddress,
    message: messageText || recipientName,
    scheduledFor: parsedTime.timestamp,
    createdAt: now,
    status: 'pending',
  };

  const whenLabel = formatScheduledDateTime(item.scheduledFor);
  const channelLabel = appName || CHANNEL_META[channel].label;
  const reply =
    language === 'gu-IN'
      ? `${whenLabel} માટે ${channelLabel} મેસેજ શેડ્યૂલ કરી દીધો છે (${item.recipientName}: "${item.message}"). સમય થશે એટલે તમને એલર્ટ મળશે અને 1 ટૅપથી મોકલી શકશો.`
      : language === 'hi-IN'
        ? `${whenLabel} के लिए ${channelLabel} संदेश शेड्यूल कर दिया है (${item.recipientName}: "${item.message}")। समय होने पर अलर्ट मिलेगा और 1 टैप में भेज सकेंगे।`
        : `Scheduled ${channelLabel} message for ${whenLabel} (${item.recipientName}: "${item.message}"). I'll alert you at that exact time so you can send it with one tap.`;

  return {
    item,
    reply,
    action: {
      type: 'schedule_message',
      label: `Scheduled · ${whenLabel}`,
      subtitle: `${channelLabel} → ${item.recipientName}: "${item.message}"`,
      scheduledMessage: item,
    },
  };
}
