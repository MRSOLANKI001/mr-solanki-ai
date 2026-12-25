import type { FestivalMode } from '../utils/festivalTheme';

export type VoiceLanguage = 'en-US' | 'gu-IN' | 'hi-IN';

export interface LanguageOption {
  code: VoiceLanguage;
  label: string;
  nativeLabel: string;
  shortLabel: string;
  placeholder: string;
}

export interface SavedContact {
  id: string;
  name: string;
  phone: string;
}

export interface SavedNote {
  id: string;
  text: string;
  createdAt: number;
}

export interface SavedSite {
  id: string;
  url: string;
  hostname: string;
  title: string;
  wordCount?: number;
  lastUsedAt: number;
}

export type ScheduledChannel = 'whatsapp' | 'sms' | 'email' | 'other';

export type ScheduledStatus = 'pending' | 'sent';

export type ScheduledDeliveryMode = 'manual' | 'cloud_api';

export type ScheduledAutoSendStatus = 'queued' | 'sending' | 'sent' | 'failed';

export interface ScheduledMessage {
  id: string;
  channel: ScheduledChannel;
  appName?: string;
  recipientName: string;
  recipientAddress: string;
  subject?: string;
  message: string;
  scheduledFor: number;
  createdAt: number;
  status: ScheduledStatus;
  sentAt?: number;
  notifiedAt?: number;
  deliveryMode?: ScheduledDeliveryMode;
  autoSendStatus?: ScheduledAutoSendStatus;
  serverJobId?: string;
  autoSendError?: string;
  templateName?: string;
  templateLang?: string;
  providerMessageId?: string;
}

export type AssistantActionType =
  | 'open_app'
  | 'make_call'
  | 'send_whatsapp'
  | 'send_sms'
  | 'send_email'
  | 'play_youtube'
  | 'search_web'
  | 'open_maps'
  | 'set_timer'
  | 'add_note'
  | 'schedule_message'
  | 'app_control';

export interface AssistantAction {
  type: AssistantActionType;
  label: string;
  subtitle?: string;
  targetUrl?: string;
  androidIntentUrl?: string;
  openInNewTab?: boolean;
  appKey?: string;
  contactName?: string;
  phoneNumber?: string;
  messageText?: string;
  emailAddress?: string;
  emailSubject?: string;
  query?: string;
  durationSeconds?: number;
  controlCommand?: 'open_settings' | 'lock_app' | 'new_chat' | 'switch_language';
  targetLanguage?: VoiceLanguage;
  needsPhoneNumber?: boolean;
  noteText?: string;
  scheduledMessage?: ScheduledMessage;
}

export interface LiveSource {
  title: string;
  url: string;
  source?: string;
}

export interface SheetTabMeta {
  sheetId: number;
  title: string;
  rowCount: number;
  columnCount: number;
}

export interface ActiveGoogleSheet {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  tabs: SheetTabMeta[];
  activeTab: string;
  values: string[][];
  totalRowsLoaded: number;
  fetchedAt: number;
}

export interface DriveSpreadsheetSummary {
  id: string;
  name: string;
  modifiedTime?: string;
}

export type SheetActionOperation = 'append_rows' | 'update_range' | 'clear_range';

export interface PendingSheetAction {
  id: string;
  operation: SheetActionOperation;
  spreadsheetId: string;
  spreadsheetTitle: string;
  tabName: string;
  range?: string;
  values?: string[][];
  summary: string;
}

export type SheetActionStatus = 'pending' | 'applying' | 'applied' | 'cancelled' | 'error';

export interface CreatedFileAttachment {
  workbookId: string;
  fileName: string;
  sheetName: string;
  rowCount: number;
  colCount: number;
  summary: string;
  previewRows: string[][];
  savedLocal: true;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  language?: VoiceLanguage;
  isError?: boolean;
  action?: AssistantAction;
  sources?: LiveSource[];
  sheetAction?: PendingSheetAction;
  sheetActionStatus?: SheetActionStatus;
  sheetActionError?: string;
  createdFile?: CreatedFileAttachment;
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
}

export interface AppSettings {
  appName: string;
  customLogo: string | null;
  pin: string;
  language: VoiceLanguage;
  autoSpeak: boolean;
  autoSendVoice: boolean;
  wakeWordEnabled: boolean;
  skipPinOnLaunch: boolean;
  ownerPinEnabled?: boolean;
  festivalMode?: FestivalMode;
}
