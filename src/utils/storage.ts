import type {
  AppSettings,
  AssistantAction,
  ChatMessage,
  ChatSession,
  CreatedFileAttachment,
  LanguageOption,
  SavedContact,
  SavedNote,
  SavedSite,
  ScheduledMessage,
  VoiceLanguage,
} from '../types/chat';
import { sanitizeStoredScheduledMessages } from './scheduledMessages';
import { FESTIVAL_THEMES, type FestivalMode } from './festivalTheme';

export const DEFAULT_PIN = '1234';
export const DEFAULT_APP_NAME = 'MR SOLANKI AI';
export const DEFAULT_LOGO_PATH = '/src/assets/images/solanki_gold_emblem_1796209276445.jpg';

export const SETTINGS_STORAGE_KEY = 'mr_solanki_ai_settings_v1';
export const SESSIONS_STORAGE_KEY = 'mr_solanki_ai_sessions_v1';
export const CONTACTS_STORAGE_KEY = 'mr_solanki_ai_contacts_v1';
export const NOTES_STORAGE_KEY = 'mr_solanki_ai_notes_v1';
export const SAVED_SITES_STORAGE_KEY = 'mr_solanki_ai_sites_v1';
export const SCHEDULED_MESSAGES_STORAGE_KEY = 'mr_solanki_ai_scheduled_v1';

export const VOICE_LANGUAGES: readonly LanguageOption[] = [
  {
    code: 'en-US',
    label: 'English',
    nativeLabel: 'English',
    shortLabel: 'EN',
    placeholder: 'Ask anything or tap mic...',
  },
  {
    code: 'gu-IN',
    label: 'Gujarati',
    nativeLabel: 'ગુજરાતી',
    shortLabel: 'ગુજ',
    placeholder: 'ગુજરાતીમાં પૂછો અથવા બોલો...',
  },
  {
    code: 'hi-IN',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    shortLabel: 'हिन्दी',
    placeholder: 'हिन्दी में पूछें या बोलें...',
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  appName: DEFAULT_APP_NAME,
  customLogo: null,
  pin: DEFAULT_PIN,
  language: 'en-US',
  autoSpeak: false,
  autoSendVoice: true,
  wakeWordEnabled: false,
  skipPinOnLaunch: true,
  ownerPinEnabled: false,
  festivalMode: 'auto',
};

export function getLanguageOption(code: VoiceLanguage): LanguageOption {
  return VOICE_LANGUAGES.find((item) => item.code === code) ?? VOICE_LANGUAGES[0];
}

export function shouldAutoSpeakReply(
  initiatedByVoice: boolean,
  autoSpeakSetting: boolean
): boolean {
  return initiatedByVoice || autoSpeakSetting;
}

export function isFourDigitPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

export function shouldRequirePinOnLaunch(settings: Pick<AppSettings, 'ownerPinEnabled' | 'skipPinOnLaunch'>): boolean {
  return settings.ownerPinEnabled === true && !settings.skipPinOnLaunch;
}

export function validatePinAttempt(attempt: string, expectedPin: string): boolean {
  if (!isFourDigitPin(attempt)) {
    return false;
  }
  const normalizedExpected = isFourDigitPin(expectedPin) ? expectedPin : DEFAULT_PIN;
  return attempt === normalizedExpected;
}

export function validatePinChange(
  currentInput: string,
  newPin: string,
  confirmPin: string,
  savedPin: string
): { valid: boolean; error?: string } {
  if (!validatePinAttempt(currentInput, savedPin)) {
    return { valid: false, error: 'Current PIN is incorrect.' };
  }
  if (!isFourDigitPin(newPin)) {
    return { valid: false, error: 'New PIN must be exactly 4 digits.' };
  }
  if (newPin !== confirmPin) {
    return { valid: false, error: 'New PIN and confirmation do not match.' };
  }
  return { valid: true };
}

export function deriveSessionTitle(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return 'New Conversation';
  }
  if (cleaned.length <= 44) {
    return cleaned;
  }
  return `${cleaned.slice(0, 41).trimEnd()}...`;
}

export function createSession(id: string, now: number = Date.now()): ChatSession {
  return {
    id,
    title: 'New Conversation',
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

export function appendMessageToSession(
  session: ChatSession,
  message: ChatMessage
): ChatSession {
  const isFirstUserMessage =
    message.role === 'user' &&
    !session.messages.some((existing) => existing.role === 'user');

  return {
    ...session,
    title: isFirstUserMessage ? deriveSessionTitle(message.content) : session.title,
    updatedAt: message.timestamp,
    messages: [...session.messages, message],
  };
}

export function deleteSessionById(
  sessions: ChatSession[],
  sessionId: string
): ChatSession[] {
  return sessions.filter((s) => s.id !== sessionId);
}

export function detectTextLanguage(text: string, fallback: VoiceLanguage = 'en-US'): VoiceLanguage {
  const gujaratiCount = (text.match(/[\u0A80-\u0AFF]/g) ?? []).length;
  const devanagariCount = (text.match(/[\u0900-\u097F]/g) ?? []).length;

  if (gujaratiCount >= 3 && gujaratiCount >= devanagariCount) {
    return 'gu-IN';
  }
  if (devanagariCount >= 3 && devanagariCount > gujaratiCount) {
    return 'hi-IN';
  }
  return fallback;
}

export function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' code snippet ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeStoredSettings(raw: unknown): AppSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  const appName =
    typeof obj.appName === 'string' && obj.appName.trim().length > 0
      ? obj.appName.trim().slice(0, 40)
      : DEFAULT_APP_NAME;

  const customLogo =
    typeof obj.customLogo === 'string' && obj.customLogo.startsWith('data:image/')
      ? obj.customLogo
      : null;

  const pin = typeof obj.pin === 'string' && isFourDigitPin(obj.pin) ? obj.pin : DEFAULT_PIN;

  const language: VoiceLanguage =
    obj.language === 'gu-IN' || obj.language === 'hi-IN' || obj.language === 'en-US'
      ? obj.language
      : 'en-US';

  const autoSpeak = typeof obj.autoSpeak === 'boolean' ? obj.autoSpeak : false;
  const autoSendVoice =
    typeof obj.autoSendVoice === 'boolean' ? obj.autoSendVoice : true;
  const wakeWordEnabled =
    typeof obj.wakeWordEnabled === 'boolean' ? obj.wakeWordEnabled : false;
  const ownerPinEnabled =
    typeof obj.ownerPinEnabled === 'boolean' ? obj.ownerPinEnabled : false;
  const skipPinOnLaunch = ownerPinEnabled
    ? typeof obj.skipPinOnLaunch === 'boolean'
      ? obj.skipPinOnLaunch
      : false
    : true;

  const festivalMode: FestivalMode =
    typeof obj.festivalMode === 'string' &&
    (obj.festivalMode === 'auto' || obj.festivalMode in FESTIVAL_THEMES)
      ? (obj.festivalMode as FestivalMode)
      : 'auto';

  return {
    appName,
    customLogo,
    pin,
    language,
    autoSpeak,
    autoSendVoice,
    wakeWordEnabled,
    skipPinOnLaunch,
    ownerPinEnabled,
    festivalMode,
  };
}

export function sanitizeStoredSessions(raw: unknown): ChatSession[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const valid: ChatSession[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const s = item as Record<string, unknown>;
    if (typeof s.id !== 'string' || !Array.isArray(s.messages)) continue;

    const messages: ChatMessage[] = [];
    for (const msg of s.messages) {
      if (!msg || typeof msg !== 'object') continue;
      const m = msg as Record<string, unknown>;
      if (
        typeof m.id === 'string' &&
        (m.role === 'user' || m.role === 'assistant') &&
        typeof m.content === 'string'
      ) {
        const action =
          m.action &&
          typeof m.action === 'object' &&
          typeof (m.action as Record<string, unknown>).type === 'string' &&
          typeof (m.action as Record<string, unknown>).label === 'string'
            ? (m.action as AssistantAction)
            : undefined;

        const rawFile = m.createdFile as Record<string, unknown> | undefined;
        const createdFile: CreatedFileAttachment | undefined =
          rawFile &&
          typeof rawFile === 'object' &&
          typeof rawFile.workbookId === 'string' &&
          typeof rawFile.fileName === 'string' &&
          typeof rawFile.sheetName === 'string' &&
          typeof rawFile.rowCount === 'number' &&
          typeof rawFile.colCount === 'number' &&
          Array.isArray(rawFile.previewRows)
            ? {
                workbookId: rawFile.workbookId,
                fileName: rawFile.fileName,
                sheetName: rawFile.sheetName,
                rowCount: rawFile.rowCount,
                colCount: rawFile.colCount,
                summary: typeof rawFile.summary === 'string' ? rawFile.summary : rawFile.fileName,
                previewRows: rawFile.previewRows
                  .filter((r): r is unknown[] => Array.isArray(r))
                  .slice(0, 6)
                  .map((r) => r.slice(0, 10).map((cell) => String(cell ?? ''))),
                savedLocal: true,
              }
            : undefined;

        messages.push({
          id: m.id,
          role: m.role,
          content: m.content,
          timestamp: typeof m.timestamp === 'number' ? m.timestamp : Date.now(),
          language:
            m.language === 'gu-IN' || m.language === 'hi-IN' || m.language === 'en-US'
              ? m.language
              : undefined,
          isError: Boolean(m.isError),
          action,
          ...(createdFile ? { createdFile } : {}),
          sources: Array.isArray(m.sources)
            ? m.sources.filter(
                (src): src is { title: string; url: string; source?: string } =>
                  Boolean(src) &&
                  typeof src === 'object' &&
                  typeof (src as { url?: unknown }).url === 'string' &&
                  /^https?:\/\//i.test((src as { url: string }).url)
              )
            : undefined,
        });
      }
    }

    valid.push({
      id: s.id,
      title:
        typeof s.title === 'string' && s.title.trim().length > 0
          ? s.title.trim()
          : 'New Conversation',
      createdAt: typeof s.createdAt === 'number' ? s.createdAt : Date.now(),
      updatedAt: typeof s.updatedAt === 'number' ? s.updatedAt : Date.now(),
      messages,
    });
  }
  return valid.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function loadSettings(): AppSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return sanitizeStoredSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AppSettings): boolean {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}

export function loadSessions(): ChatSession[] {
  try {
    const raw = window.localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (!raw) return [];
    return sanitizeStoredSessions(JSON.parse(raw));
  } catch {
    return [];
  }
}

const MAX_STORED_SESSIONS = 40;
const MAX_MESSAGES_PER_SESSION = 100;

function trimSessionsForStorage(sessions: ChatSession[], maxSessions = MAX_STORED_SESSIONS): ChatSession[] {
  return sessions.slice(0, maxSessions).map((session) =>
    session.messages.length > MAX_MESSAGES_PER_SESSION
      ? { ...session, messages: session.messages.slice(-MAX_MESSAGES_PER_SESSION) }
      : session
  );
}

export function saveSessions(sessions: ChatSession[]): boolean {
  try {
    const trimmed = trimSessionsForStorage(sessions);
    window.localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(trimmed));
    return true;
  } catch {
    try {
      // Recover gracefully from localStorage QuotaExceededError by keeping the 10 most recent chats
      const compact = trimSessionsForStorage(sessions, 10);
      window.localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(compact));
      return true;
    } catch {
      return false;
    }
  }
}

export function loadContacts(): SavedContact[] {
  try {
    const raw = window.localStorage.getItem(CONTACTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedContact =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as SavedContact).id === 'string' &&
        typeof (item as SavedContact).name === 'string' &&
        typeof (item as SavedContact).phone === 'string'
    );
  } catch {
    return [];
  }
}

export function saveContacts(contacts: SavedContact[]): boolean {
  try {
    window.localStorage.setItem(CONTACTS_STORAGE_KEY, JSON.stringify(contacts));
    return true;
  } catch {
    return false;
  }
}

export function loadNotes(): SavedNote[] {
  try {
    const raw = window.localStorage.getItem(NOTES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedNote =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as SavedNote).id === 'string' &&
        typeof (item as SavedNote).text === 'string'
    );
  } catch {
    return [];
  }
}

export function saveNotes(notes: SavedNote[]): boolean {
  try {
    window.localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes));
    return true;
  } catch {
    return false;
  }
}

export function loadSavedSites(): SavedSite[] {
  try {
    const raw = window.localStorage.getItem(SAVED_SITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedSite =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as SavedSite).id === 'string' &&
          typeof (item as SavedSite).url === 'string' &&
          /^https?:\/\//i.test((item as SavedSite).url) &&
          typeof (item as SavedSite).hostname === 'string' &&
          typeof (item as SavedSite).title === 'string'
      )
      .slice(0, 15);
  } catch {
    return [];
  }
}

export function saveSavedSites(sites: SavedSite[]): boolean {
  try {
    window.localStorage.setItem(
      SAVED_SITES_STORAGE_KEY,
      JSON.stringify(sites.slice(0, 15))
    );
    return true;
  } catch {
    return false;
  }
}

export function loadScheduledMessages(): ScheduledMessage[] {
  try {
    const raw = window.localStorage.getItem(SCHEDULED_MESSAGES_STORAGE_KEY);
    if (!raw) return [];
    return sanitizeStoredScheduledMessages(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveScheduledMessages(items: ScheduledMessage[]): boolean {
  try {
    window.localStorage.setItem(
      SCHEDULED_MESSAGES_STORAGE_KEY,
      JSON.stringify(items.slice(0, 100))
    );
    return true;
  } catch {
    return false;
  }
}

export function formatTimeShort(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}

export function formatRelativeDate(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isSameDay) {
    return formatTimeShort(timestamp);
  }
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
    }).format(date);
  } catch {
    return '';
  }
}
