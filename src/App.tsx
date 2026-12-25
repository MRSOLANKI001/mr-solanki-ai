import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  CalendarClock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  Loader2,
  Lock,
  Mail,
  Menu,
  Mic,
  MicOff,
  Radio,
  RefreshCw,
  SendHorizontal,
  Settings,
  VolumeX,
  X,
} from './components/Icons';
import type {
  ActiveGoogleSheet,
  AppSettings,
  AssistantAction,
  ChatMessage,
  ChatSession,
  DriveSpreadsheetSummary,
  LiveSource,
  PendingSheetAction,
  SavedContact,
  SavedNote,
  SavedSite,
  ScheduledMessage,
  VoiceLanguage,
} from './types/chat';
import {
  VOICE_LANGUAGES,
  appendMessageToSession,
  createSession,
  deleteSessionById,
  getLanguageOption,
  loadContacts,
  loadNotes,
  loadSavedSites,
  loadScheduledMessages,
  loadSessions,
  loadSettings,
  saveContacts,
  saveNotes,
  saveSavedSites,
  saveScheduledMessages,
  saveSessions,
  saveSettings,
  shouldAutoSpeakReply,
  shouldRequirePinOnLaunch,
} from './utils/storage';
import {
  buildScheduledLaunchAction,
  isScheduledMessageDue,
  parseScheduledMessageCommand,
} from './utils/scheduledMessages';
import {
  extractUrlFromMessage,
  mergeUserPastedSiteData,
  type ActiveSiteSummary,
  type SiteActionStep,
  type SitePageData,
} from './utils/siteReader';
import { shouldRouteToSiteAgent, type SiteFormDraft } from './utils/siteAgent';
import {
  buildAndroidIntentUrl,
  formatWhatsAppDigits,
  getBestLaunchTarget,
  normalizePhoneNumber,
  parseLocalVoiceCommand,
  triggerActionLink,
} from './utils/assistantActions';
import { BrandLogo } from './components/BrandLogo';
import { HistorySidebar } from './components/HistorySidebar';
import { MessageBubble } from './components/MessageBubble';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { LiveTimerBanner, type ActiveTimer } from './components/LiveTimerBanner';
import { PinLockScreen } from './components/PinLockScreen';
import { SettingsModal } from './components/SettingsModal';
import { SiteWorkspaceModal } from './components/SiteWorkspaceModal';
import { LiveWebBrowser } from './components/LiveWebBrowser';
import type { User } from 'firebase/auth';
import { ScheduledMessagesModal, type WhatsAppCloudStatus } from './components/ScheduledMessagesModal';
import { DueMessageBanner } from './components/DueMessageBanner';
import {
  clearGoogleAccessToken,
  formatGoogleAuthError,
  getGoogleAccessToken,
  hasWorkspaceAccessToken,
  initGoogleAuth,
  signInWithGoogleAccount,
  signOutGoogleAccount,
  type GoogleAuthScopeMode,
} from './utils/googleAuth';
import {
  buildWorkspaceAiContext,
  listCalendarEvents,
  listDriveFiles,
  listGmailMessages,
  shouldFetchWorkspaceContext,
} from './utils/googleWorkspace';
import {
  appendSheetRows,
  buildSheetAiContext,
  clearSheetRange,
  createNewSpreadsheet,
  listRecentSpreadsheets,
  loadActiveGoogleSheet,
  openGoogleSheetPicker,
  parseSheetActionFromReply,
  SheetsApiAuthError,
  stripStreamingSheetAction,
  updateSheetRange,
} from './utils/googleSheets';
import { SheetsWorkspaceModal } from './components/SheetsWorkspaceModal';
import { WorkspaceHubModal } from './components/WorkspaceHubModal';
import { ExcelWorkspaceModal } from './components/ExcelWorkspaceModal';
import {
  applyWorkbookAction,
  buildWorkbookAiContext,
  createBlankWorkbook,
  exportWorkbookToXlsxBytes,
  getDownloadBaseName,
  isLocalWorkbookId,
  triggerWorkbookFileDownload,
  type LocalWorkbook,
} from './utils/excelWorkbook';
import {
  buildWorkbookFromSpec,
  exportWorkbookToCsvText,
  loadActiveWorkbookId,
  loadSavedWorkbooks,
  parseCreateFileFromReply,
  saveActiveWorkbookId,
  saveWorkbooksList,
  stripStreamingCreateFile,
  upsertSavedWorkbook,
} from './utils/createdFileAction';
import type { CreatedFileAttachment } from './types/chat';
import { FloatingSideAi } from './components/FloatingSideAi';
import {
  buildPipWindowCss,
  getSideActionLabels,
  supportsDocumentPip,
} from './utils/floatingSideAi';
import { LegalPage, type LegalDocType } from './components/LegalPage';
import {
  isOwnerAccount,
  mergeOwnerProtectedSettings,
} from './utils/ownerAccess';
import { useVoiceInput } from './hooks/useVoiceInput';
import { useTextToSpeech } from './hooks/useTextToSpeech';
import { useWakeWord } from './hooks/useWakeWord';
import {
  applyFestivalThemeToDocument,
  resolveFestivalTheme,
} from './utils/festivalTheme';

interface StarterPrompt {
  label: string;
  prompt: string;
  language: VoiceLanguage;
}

const STARTER_PROMPTS: readonly StarterPrompt[] = [
  {
    label: 'Open App · ગુજરાતી',
    prompt: 'YouTube khol',
    language: 'gu-IN',
  },
  {
    label: 'Phone Call · English',
    prompt: 'Call 9876543210',
    language: 'en-US',
  },
  {
    label: 'Live Timer · ગુજરાતી',
    prompt: '2 minute no timer lagav',
    language: 'gu-IN',
  },
];

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function getUrlLaunchMode(): { autoUnlock: boolean; wake: boolean; voice: boolean } {
  if (typeof window === 'undefined') {
    return { autoUnlock: false, wake: false, voice: false };
  }
  const params = new URLSearchParams(window.location.search);
  const wake = params.get('wake') === '1';
  const voice = params.get('voice') === '1';
  const autostart = params.get('autostart') === '1';
  return {
    autoUnlock: autostart || wake || voice,
    wake,
    voice,
  };
}

function playTimerChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [587.33, 880, 1174.66];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const startAt = ctx.currentTime + idx * 0.18;
      gain.gain.setValueAtTime(0.001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.18, startAt + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt);
      osc.stop(startAt + 0.48);
    });
  } catch {
    // Ignore audio context autoplay restrictions
  }
}

export default function App() {
  const [legalDoc, setLegalDoc] = useState<LegalDocType | null>(() => {
    if (typeof window === 'undefined') return null;
    const p = window.location.pathname.replace(/\/+$/, '');
    if (p === '/privacy') return 'privacy';
    if (p === '/terms') return 'terms';
    return null;
  });

  const navigateLegal = useCallback((path: '/' | '/privacy' | '/terms') => {
    if (typeof window !== 'undefined' && window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setLegalDoc(path === '/privacy' ? 'privacy' : path === '/terms' ? 'terms' : null);
    if (typeof window !== 'undefined') window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const onPop = () => {
      const p = window.location.pathname.replace(/\/+$/, '');
      setLegalDoc(p === '/privacy' ? 'privacy' : p === '/terms' ? 'terms' : null);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const launchModeRef = useRef(getUrlLaunchMode());
  const [settings, setSettings] = useState<AppSettings>(() => {
    const loaded = loadSettings();
    if (launchModeRef.current.wake && !loaded.wakeWordEnabled) {
      return { ...loaded, wakeWordEnabled: true };
    }
    return loaded;
  });
  const [contacts, setContacts] = useState<SavedContact[]>(() => loadContacts());
  const [notes, setNotes] = useState<SavedNote[]>(() => loadNotes());
  const [savedSites, setSavedSites] = useState<SavedSite[]>(() => loadSavedSites());
  const [scheduledMessages, setScheduledMessages] = useState<ScheduledMessage[]>(() =>
    loadScheduledMessages()
  );
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [scheduleClockTs, setScheduleClockTs] = useState(() => Date.now());
  const [whatsappCloudStatus, setWhatsappCloudStatus] = useState<WhatsAppCloudStatus | null>(null);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [activeSite, setActiveSite] = useState<ActiveSiteSummary | null>(null);
  const [sitePage, setSitePage] = useState<SitePageData | null>(null);
  const [siteActionLog, setSiteActionLog] = useState<SiteActionStep[]>([]);
  const [isAgentWorking, setIsAgentWorking] = useState(false);
  const [agentStatus, setAgentStatus] = useState<string | null>(null);
  const [agentReply, setAgentReply] = useState<string | null>(null);
  const [siteFormDraft, setSiteFormDraft] = useState<SiteFormDraft | null>(null);
  const [browserHistory, setBrowserHistory] = useState<SitePageData[]>([]);
  const [browserHistoryIdx, setBrowserHistoryIdx] = useState<number>(-1);
  const [isBrowserOpen, setIsBrowserOpen] = useState(false);
  const [browserLoading, setBrowserLoading] = useState(false);
  const [browserError, setBrowserError] = useState<string | null>(null);
  const [isSiteModalOpen, setIsSiteModalOpen] = useState(false);
  const [isRefreshingSite, setIsRefreshingSite] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState<boolean>(
    () => launchModeRef.current.autoUnlock || !shouldRequirePinOnLaunch(loadSettings())
  );
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const isOwner = isOwnerAccount(googleUser);
  const [isSigningInGoogle, setIsSigningInGoogle] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [googleTokenVersion, setGoogleTokenVersion] = useState(0);
  const [isSheetsModalOpen, setIsSheetsModalOpen] = useState(false);
  const [isWorkspaceModalOpen, setIsWorkspaceModalOpen] = useState(false);
  const [activeSheet, setActiveSheet] = useState<ActiveGoogleSheet | null>(null);
  const [recentSheets, setRecentSheets] = useState<DriveSpreadsheetSummary[]>([]);
  const [isLoadingRecentSheets, setIsLoadingRecentSheets] = useState(false);
  const [isLoadingSheet, setIsLoadingSheet] = useState(false);
  const [sheetsError, setSheetsError] = useState<string | null>(null);
  const [sheetsNotice, setSheetsNotice] = useState<string | null>(null);
  const [isExcelModalOpen, setIsExcelModalOpen] = useState(false);
  const [savedWorkbooks, setSavedWorkbooks] = useState<LocalWorkbook[]>(() =>
    loadSavedWorkbooks()
  );
  const savedWorkbooksRef = useRef<LocalWorkbook[]>(savedWorkbooks);
  savedWorkbooksRef.current = savedWorkbooks;
  const [activeWorkbook, setActiveWorkbook] = useState<LocalWorkbook | null>(() => {
    const initialList = loadSavedWorkbooks();
    const activeId = loadActiveWorkbookId();
    if (!activeId) return null;
    return initialList.find((w) => w.id === activeId) ?? null;
  });
  const activeWorkbookRef = useRef<LocalWorkbook | null>(null);
  activeWorkbookRef.current = activeWorkbook;
  const [sessions, setSessions] = useState<ChatSession[]>(() => {
    const existing = loadSessions();
    return existing.length > 0 ? existing : [createSession(generateId('chat'))];
  });
  const [activeSessionId, setActiveSessionId] = useState<string>(() => sessions[0]?.id ?? '');

  const [inputText, setInputText] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [activeLanguage, setActiveLanguage] = useState<VoiceLanguage>(settings.language);
  const [isSending, setIsSending] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [activeTimer, setActiveTimer] = useState<ActiveTimer | null>(null);
  const [pendingLaunchAction, setPendingLaunchAction] = useState<AssistantAction | null>(null);
  const [launchNeedsManualTap, setLaunchNeedsManualTap] = useState(false);
  const [lastLaunchedApp, setLastLaunchedApp] = useState<AssistantAction | null>(null);
  const [isSideAiOpen, setIsSideAiOpen] = useState(false);
  const [isSideAiExpanded, setIsSideAiExpanded] = useState(false);
  const [isPipOpen, setIsPipOpen] = useState(false);
  const [pipNotice, setPipNotice] = useState<string | null>(null);
  const pipWindowRef = useRef<Window | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const sendMessageRef = useRef<
    (
      rawText: string,
      languageOverride?: VoiceLanguage,
      initiatedByVoice?: boolean,
      skipAppendUserMessage?: boolean
    ) => Promise<void>
  >(async () => {});
  const contactsRef = useRef(contacts);
  contactsRef.current = contacts;
  const activeLanguageRef = useRef(activeLanguage);
  activeLanguageRef.current = activeLanguage;
  const pendingVoiceInputRef = useRef(false);

  const {
    speakingMessageId,
    loadingMessageId,
    ttsError,
    speak,
    stop: stopSpeaking,
    clearTtsError,
  } = useTextToSpeech();

  // Ensure activeSessionId always points to a valid session
  useEffect(() => {
    if (sessions.length === 0) {
      const fresh = createSession(generateId('chat'));
      setSessions([fresh]);
      setActiveSessionId(fresh.id);
    } else if (!sessions.some((s) => s.id === activeSessionId)) {
      setActiveSessionId(sessions[0].id);
    }
  }, [activeSessionId, sessions]);

  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;

  // Debounce session persistence to keep streaming & typing silky smooth
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveSessions(sessions);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [sessions]);

  useEffect(() => {
    const flush = () => saveSessions(sessionsRef.current);
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);

  useEffect(() => {
    saveContacts(contacts);
  }, [contacts]);

  useEffect(() => {
    saveNotes(notes);
  }, [notes]);

  useEffect(() => {
    saveSavedSites(savedSites);
  }, [savedSites]);

  useEffect(() => {
    saveScheduledMessages(scheduledMessages);
  }, [scheduledMessages]);

  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (signedInUser) => {
        setGoogleUser(signedInUser);
      },
      () => {
        setGoogleUser(null);
      }
    );
    return unsubscribe;
  }, []);

  // Direct link shortcut: /?owner=1 opens Settings straight to the Owner Account sign-in card
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('owner') === '1') {
        setIsSettingsOpen(true);
      } else if (params.get('workspace') === '1') {
        setIsWorkspaceModalOpen(true);
      }
    } catch {
      // Ignore URL parsing errors in restricted environments
    }
  }, []);

  const hasGoogleToken = googleTokenVersion >= 0 && Boolean(getGoogleAccessToken());
  const hasWorkspaceToken = googleTokenVersion >= 0 && hasWorkspaceAccessToken();

  const handleSheetsAuthExpiry = useCallback((message?: string) => {
    clearGoogleAccessToken();
    setGoogleTokenVersion((v) => v + 1);
    setSheetsError(message || 'Your Google Sheets access expired. Please sign in again.');
  }, []);

  const handleGoogleSignIn = useCallback(
    async (scopeMode: boolean | GoogleAuthScopeMode = false): Promise<void> => {
      setIsSigningInGoogle(true);
      setAuthNotice(null);
      setSheetsError(null);
      try {
        const result = await signInWithGoogleAccount(scopeMode);
        setGoogleUser(result.user);
        setGoogleTokenVersion((v) => v + 1);
      } catch (err) {
        setAuthNotice(formatGoogleAuthError(err));
      } finally {
        setIsSigningInGoogle(false);
      }
    },
    []
  );

  const handleGoogleSignOut = useCallback(async () => {
    try {
      await signOutGoogleAccount();
    } finally {
      setGoogleUser(null);
      setGoogleTokenVersion((v) => v + 1);
      setActiveSheet(null);
      setRecentSheets([]);
      setSheetsError(null);
      setSheetsNotice(null);
      setAuthNotice(null);
    }
  }, []);

  const handleLoadRecentSheets = useCallback(async () => {
    const token = getGoogleAccessToken();
    if (!token) return;
    setIsLoadingRecentSheets(true);
    setSheetsError(null);
    try {
      const files = await listRecentSpreadsheets(token);
      setRecentSheets(files);
    } catch (err) {
      if (err instanceof SheetsApiAuthError) {
        handleSheetsAuthExpiry(err.message);
      } else {
        setSheetsError(err instanceof Error ? err.message : 'Could not load Google Sheets.');
      }
    } finally {
      setIsLoadingRecentSheets(false);
    }
  }, [handleSheetsAuthExpiry]);

  const handleOpenSheetById = useCallback(
    async (spreadsheetId: string, preferredTab?: string) => {
      const token = getGoogleAccessToken();
      if (!token) {
        setSheetsError('Please sign in with Google to open a sheet.');
        return;
      }
      setIsLoadingSheet(true);
      setSheetsError(null);
      setSheetsNotice(null);
      try {
        const loaded = await loadActiveGoogleSheet(token, spreadsheetId, preferredTab);
        setActiveWorkbook(null);
        setActiveSheet(loaded);
        setSheetsNotice(`Connected "${loaded.title}" (${loaded.activeTab}).`);
      } catch (err) {
        if (err instanceof SheetsApiAuthError) {
          handleSheetsAuthExpiry(err.message);
        } else {
          setSheetsError(err instanceof Error ? err.message : 'Could not open that spreadsheet.');
        }
      } finally {
        setIsLoadingSheet(false);
      }
    },
    [handleSheetsAuthExpiry]
  );

  const handleBrowseDrivePicker = useCallback(async () => {
    const token = getGoogleAccessToken();
    if (!token) {
      setSheetsError('Please sign in with Google first.');
      return;
    }
    setSheetsError(null);
    try {
      const picked = await openGoogleSheetPicker(token);
      if (picked) {
        await handleOpenSheetById(picked.id);
      }
    } catch (err) {
      setSheetsError(
        err instanceof Error
          ? err.message
          : 'Google Drive Picker could not open. Use Recent Sheets or paste a link.'
      );
    }
  }, [handleOpenSheetById]);

  const handleCreateSpreadsheet = useCallback(
    async (title: string) => {
      const token = getGoogleAccessToken();
      if (!token) {
        setSheetsError('Please sign in with Google first.');
        return;
      }
      setIsLoadingSheet(true);
      setSheetsError(null);
      setSheetsNotice(null);
      try {
        const created = await createNewSpreadsheet(token, title);
        setActiveWorkbook(null);
        setActiveSheet(created);
        setSheetsNotice(`Created "${created.title}".`);
        void handleLoadRecentSheets();
      } catch (err) {
        if (err instanceof SheetsApiAuthError) {
          handleSheetsAuthExpiry(err.message);
        } else {
          setSheetsError(err instanceof Error ? err.message : 'Could not create spreadsheet.');
        }
      } finally {
        setIsLoadingSheet(false);
      }
    },
    [handleLoadRecentSheets, handleSheetsAuthExpiry]
  );

  const persistWorkbook = useCallback((workbook: LocalWorkbook, makeActive = true) => {
    const nextList = upsertSavedWorkbook(savedWorkbooksRef.current, workbook);
    savedWorkbooksRef.current = nextList;
    setSavedWorkbooks(nextList);
    saveWorkbooksList(nextList);
    if (makeActive) {
      activeWorkbookRef.current = workbook;
      setActiveWorkbook(workbook);
      saveActiveWorkbookId(workbook.id);
    }
  }, []);

  const clearActiveWorkbook = useCallback(() => {
    activeWorkbookRef.current = null;
    setActiveWorkbook(null);
    saveActiveWorkbookId(null);
  }, []);

  const findWorkbookById = useCallback((workbookId: string): LocalWorkbook | null => {
    if (activeWorkbookRef.current?.id === workbookId) {
      return activeWorkbookRef.current;
    }
    return savedWorkbooksRef.current.find((w) => w.id === workbookId) ?? null;
  }, []);

  const handleDownloadWorkbookXlsx = useCallback(
    (workbookId: string) => {
      const target = findWorkbookById(workbookId);
      if (!target) return;
      const bytes = exportWorkbookToXlsxBytes(target);
      triggerWorkbookFileDownload(
        bytes,
        `${getDownloadBaseName(target.fileName)}.xlsx`,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
    },
    [findWorkbookById]
  );

  const handleDownloadWorkbookCsv = useCallback(
    (workbookId: string) => {
      const target = findWorkbookById(workbookId);
      if (!target) return;
      const csv = exportWorkbookToCsvText(target);
      triggerWorkbookFileDownload(
        csv,
        `${getDownloadBaseName(target.fileName)}.csv`,
        'text/csv;charset=utf-8'
      );
    },
    [findWorkbookById]
  );

  const handleOpenSavedWorkbook = useCallback(
    (workbookId: string) => {
      const target = findWorkbookById(workbookId);
      if (!target) return;
      setActiveSheet(null);
      activeWorkbookRef.current = target;
      setActiveWorkbook(target);
      saveActiveWorkbookId(target.id);
      setIsExcelModalOpen(true);
    },
    [findWorkbookById]
  );

  const handleDeleteSavedWorkbook = useCallback((workbookId: string) => {
    const nextList = savedWorkbooksRef.current.filter((w) => w.id !== workbookId);
    savedWorkbooksRef.current = nextList;
    setSavedWorkbooks(nextList);
    saveWorkbooksList(nextList);
    if (activeWorkbookRef.current?.id === workbookId) {
      activeWorkbookRef.current = null;
      setActiveWorkbook(null);
      saveActiveWorkbookId(null);
    }
  }, []);

  const applyLocalWorkbookMutation = useCallback(
    (action: PendingSheetAction): { ok: boolean; error?: string } => {
      const current = activeWorkbookRef.current;
      if (!current) {
        return { ok: false, error: 'No Excel/CSV file is currently loaded.' };
      }
      try {
        const updated = applyWorkbookAction(current, action);
        persistWorkbook(updated, true);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not update Excel/CSV file.',
        };
      }
    },
    [persistWorkbook]
  );

  const executeSheetMutation = useCallback(
    async (action: PendingSheetAction): Promise<{ ok: boolean; error?: string }> => {
      if (isLocalWorkbookId(action.spreadsheetId)) {
        return applyLocalWorkbookMutation(action);
      }
      const token = getGoogleAccessToken();
      if (!token) {
        const msg = 'Google permission expired. Sign in again to save changes.';
        handleSheetsAuthExpiry(msg);
        return { ok: false, error: msg };
      }
      try {
        if (action.operation === 'append_rows' && action.values) {
          await appendSheetRows(token, action.spreadsheetId, action.tabName, action.values);
        } else if (action.operation === 'update_range' && action.range && action.values) {
          await updateSheetRange(
            token,
            action.spreadsheetId,
            action.tabName,
            action.range,
            action.values
          );
        } else if (action.operation === 'clear_range' && action.range) {
          await clearSheetRange(token, action.spreadsheetId, action.tabName, action.range);
        } else {
          return { ok: false, error: 'Invalid Google Sheet operation.' };
        }
        // Reload live sheet immediately after confirmed write
        const refreshed = await loadActiveGoogleSheet(token, action.spreadsheetId, action.tabName);
        setActiveSheet(refreshed);
        setSheetsNotice(`Saved to "${refreshed.title}" (${refreshed.activeTab}).`);
        return { ok: true };
      } catch (err) {
        if (err instanceof SheetsApiAuthError) {
          handleSheetsAuthExpiry(err.message);
          return { ok: false, error: err.message };
        }
        const msg = err instanceof Error ? err.message : 'Failed to update Google Sheet.';
        setSheetsError(msg);
        return { ok: false, error: msg };
      }
    },
    [applyLocalWorkbookMutation, handleSheetsAuthExpiry]
  );

  const handleConfirmChatSheetAction = useCallback(
    async (messageId: string, action: PendingSheetAction) => {
      setSessions((prev) =>
        prev.map((s) => ({
          ...s,
          messages: s.messages.map((m) =>
            m.id === messageId
              ? { ...m, sheetActionStatus: 'applying', sheetActionError: undefined }
              : m
          ),
        }))
      );
      const result = await executeSheetMutation(action);
      setSessions((prev) =>
        prev.map((s) => ({
          ...s,
          messages: s.messages.map((m) =>
            m.id === messageId
              ? {
                  ...m,
                  sheetActionStatus: result.ok ? 'applied' : 'error',
                  sheetActionError: result.error,
                }
              : m
          ),
        }))
      );
    },
    [executeSheetMutation]
  );

  const handleCancelChatSheetAction = useCallback((messageId: string) => {
    setSessions((prev) =>
      prev.map((s) => ({
        ...s,
        messages: s.messages.map((m) =>
          m.id === messageId ? { ...m, sheetActionStatus: 'cancelled' } : m
        ),
      }))
    );
  }, []);

  const syncWhatsAppCloudJobs = useCallback(async () => {
    setIsSyncingCloud(true);
    try {
      const response = await fetch('/api/whatsapp/jobs');
      if (!response.ok) return;
      const data = (await response.json()) as {
        status?: WhatsAppCloudStatus;
        jobs?: Array<{
          id: string;
          clientId?: string;
          status: 'queued' | 'sending' | 'sent' | 'failed' | 'cancelled';
          lastError?: string;
          sentAt?: number;
          providerMessageId?: string;
        }>;
      };
      if (data.status) {
        setWhatsappCloudStatus(data.status);
      }
      if (Array.isArray(data.jobs) && data.jobs.length > 0) {
        const byServerId = new Map(data.jobs.map((j) => [j.id, j]));
        const byClientId = new Map(
          data.jobs.filter((j) => j.clientId).map((j) => [j.clientId!, j])
        );
        setScheduledMessages((prev) => {
          let changed = false;
          const next = prev.map((item) => {
            if (item.deliveryMode !== 'cloud_api') return item;
            const job =
              (item.serverJobId ? byServerId.get(item.serverJobId) : undefined) ??
              byClientId.get(item.id);
            if (!job || job.status === 'cancelled') return item;
            const nextStatus = job.status === 'sent' ? 'sent' : item.status;
            const nextSentAt = job.status === 'sent' ? job.sentAt ?? Date.now() : item.sentAt;
            if (
              item.serverJobId !== job.id ||
              item.autoSendStatus !== job.status ||
              item.autoSendError !== job.lastError ||
              item.status !== nextStatus ||
              item.providerMessageId !== job.providerMessageId
            ) {
              changed = true;
              return {
                ...item,
                serverJobId: job.id,
                autoSendStatus: job.status,
                autoSendError: job.lastError,
                status: nextStatus,
                sentAt: nextSentAt,
                providerMessageId: job.providerMessageId,
              };
            }
            return item;
          });
          return changed ? next : prev;
        });
      }
    } catch {
      // Ignore transient offline errors
    } finally {
      setIsSyncingCloud(false);
    }
  }, []);

  useEffect(() => {
    void syncWhatsAppCloudJobs();
  }, [syncWhatsAppCloudJobs]);

  useEffect(() => {
    if (isScheduleModalOpen) {
      void syncWhatsAppCloudJobs();
    }
  }, [isScheduleModalOpen, syncWhatsAppCloudJobs]);

  useEffect(() => {
    const hasPendingCloudJob = scheduledMessages.some(
      (i) =>
        i.deliveryMode === 'cloud_api' &&
        (i.autoSendStatus === 'queued' || i.autoSendStatus === 'sending')
    );
    if (!hasPendingCloudJob) return;
    const id = window.setInterval(() => void syncWhatsAppCloudJobs(), 15_000);
    return () => window.clearInterval(id);
  }, [scheduledMessages, syncWhatsAppCloudJobs]);

  // Live due-time alert checker (runs every 10s + on focus/visibility so missed reminders trigger immediately)
  useEffect(() => {
    const checkDue = () => {
      const now = Date.now();
      setScheduleClockTs(now);
      setScheduledMessages((prev) => {
        let changed = false;
        const newlyDue: ScheduledMessage[] = [];
        const updated = prev.map((item) => {
          const isManagedByCloud =
            item.deliveryMode === 'cloud_api' &&
            (item.autoSendStatus === 'queued' || item.autoSendStatus === 'sending');
          if (
            !isManagedByCloud &&
            item.status === 'pending' &&
            item.scheduledFor <= now &&
            !item.notifiedAt
          ) {
            changed = true;
            newlyDue.push(item);
            return { ...item, notifiedAt: now };
          }
          return item;
        });
        if (newlyDue.length > 0) {
          // Gentle notification tone via Web Audio API
          try {
            const AudioCtx =
              window.AudioContext ||
              (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (AudioCtx) {
              const ctx = new AudioCtx();
              const osc = ctx.createOscillator();
              const gain = ctx.createGain();
              osc.type = 'sine';
              osc.frequency.value = 660;
              gain.gain.value = 0.08;
              osc.connect(gain);
              gain.connect(ctx.destination);
              osc.start();
              osc.stop(ctx.currentTime + 0.18);
              window.setTimeout(() => void ctx.close().catch(() => {}), 350);
            }
          } catch {
            // Audio autoplay may be blocked before interaction
          }
          // Optional native Browser Notification if user granted permission
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            for (const due of newlyDue.slice(0, 3)) {
              try {
                new Notification(`Scheduled · ${due.appName || 'Message'}`, {
                  body: `${due.recipientName}: ${due.message}`,
                  tag: due.id,
                });
              } catch {
                // Ignore Notification constructor errors inside restricted frames
              }
            }
          }
        }
        return changed ? updated : prev;
      });
    };

    checkDue();
    const interval = window.setInterval(checkDue, 10_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') checkDue();
    };
    window.addEventListener('focus', checkDue);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', checkDue);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  useEffect(() => {
    saveSettings(settings);
    document.title = settings.appName;
  }, [settings]);

  const [festivalClockTick, setFestivalClockTick] = useState(0);
  const activeFestival = useMemo(
    () => resolveFestivalTheme(settings.festivalMode),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings.festivalMode, festivalClockTick]
  );

  useEffect(() => {
    applyFestivalThemeToDocument(activeFestival);
  }, [activeFestival]);

  useEffect(() => {
    const refreshFestival = () => setFestivalClockTick((prev) => prev + 1);
    const interval = window.setInterval(refreshFestival, 60 * 60 * 1000);
    const onVis = () => {
      if (document.visibilityState === 'visible') refreshFestival();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  const registerActiveSite = useCallback((site: ActiveSiteSummary) => {
    if (!site?.url || !/^https?:\/\//i.test(site.url)) return;
    setActiveSite(site);
    setSavedSites((prev) => {
      const filtered = prev.filter((item) => item.url !== site.url);
      const nextEntry: SavedSite = {
        id: prev.find((item) => item.url === site.url)?.id ?? generateId('site'),
        url: site.url,
        hostname: site.hostname,
        title: site.title || site.hostname,
        wordCount: site.wordCount,
        lastUsedAt: Date.now(),
      };
      return [nextEntry, ...filtered].slice(0, 15);
    });
  }, []);

  const browserHistoryRef = useRef<SitePageData[]>([]);
  browserHistoryRef.current = browserHistory;
  const browserHistoryIdxRef = useRef<number>(-1);
  browserHistoryIdxRef.current = browserHistoryIdx;

  const pushBrowserPage = useCallback((page: SitePageData, replaceCurrent = false) => {
    setSitePage(page);
    setBrowserError(null);
    const prev = browserHistoryRef.current;
    const idx = browserHistoryIdxRef.current;
    if (
      (replaceCurrent && idx >= 0 && idx < prev.length) ||
      (idx >= 0 && prev[idx]?.url === page.url)
    ) {
      const copy = [...prev];
      copy[idx] = page;
      browserHistoryRef.current = copy;
      setBrowserHistory(copy);
      return;
    }
    const next = [...prev.slice(0, idx + 1), page].slice(-12);
    const nextIdx = next.length - 1;
    browserHistoryRef.current = next;
    browserHistoryIdxRef.current = nextIdx;
    setBrowserHistory(next);
    setBrowserHistoryIdx(nextIdx);
  }, []);

  const handleConnectSite = useCallback(
    (site: SitePageData) => {
      registerActiveSite({
        url: site.url,
        hostname: site.hostname,
        title: site.title,
        wordCount: site.wordCount,
      });
      pushBrowserPage(site, false);
      setSiteActionLog([
        { action: 'opened', label: site.title || site.hostname, url: site.url },
        { action: 'extracted', label: `${site.wordCount} words` },
      ]);
      setIsSiteModalOpen(false);
      setIsBrowserOpen(true);
    },
    [pushBrowserPage, registerActiveSite]
  );

  const navigateBrowserUrl = useCallback(
    async (rawUrl: string, refresh = false) => {
      setBrowserError(null);
      setBrowserLoading(true);
      setIsBrowserOpen(true);
      try {
        const res = await fetch('/api/site/fetch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: rawUrl, refresh }),
        });
        const data = (await res.json()) as { site?: SitePageData; error?: string };
        if (!res.ok || !data.site) {
          setBrowserError(data.error || 'Could not open that website right now.');
          return;
        }
        registerActiveSite({
          url: data.site.url,
          hostname: data.site.hostname,
          title: data.site.title,
          wordCount: data.site.wordCount,
        });
        pushBrowserPage(data.site, refresh);
        setSiteActionLog([
          { action: 'opened', label: data.site.title || data.site.hostname, url: data.site.url },
          { action: 'extracted', label: `${data.site.wordCount} words` },
        ]);
      } catch {
        setBrowserError('Connection failed while opening that website.');
      } finally {
        setBrowserLoading(false);
      }
    },
    [pushBrowserPage, registerActiveSite]
  );

  const handleBrowserBack = useCallback(() => {
    if (browserHistoryIdx <= 0) return;
    const nextIdx = browserHistoryIdx - 1;
    const prevPage = browserHistory[nextIdx];
    if (!prevPage) return;
    setBrowserHistoryIdx(nextIdx);
    setSitePage(prevPage);
    setActiveSite({
      url: prevPage.url,
      hostname: prevPage.hostname,
      title: prevPage.title,
      wordCount: prevPage.wordCount,
    });
  }, [browserHistory, browserHistoryIdx]);

  const handleBrowserForward = useCallback(() => {
    if (browserHistoryIdx >= browserHistory.length - 1) return;
    const nextIdx = browserHistoryIdx + 1;
    const nextPage = browserHistory[nextIdx];
    if (!nextPage) return;
    setBrowserHistoryIdx(nextIdx);
    setSitePage(nextPage);
    setActiveSite({
      url: nextPage.url,
      hostname: nextPage.hostname,
      title: nextPage.title,
      wordCount: nextPage.wordCount,
    });
  }, [browserHistory, browserHistoryIdx]);

  const handleRefreshActiveSite = useCallback(async () => {
    if (!activeSite?.url || isRefreshingSite) return;
    setIsRefreshingSite(true);
    try {
      const res = await fetch('/api/site/fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: activeSite.url, refresh: true }),
      });
      const data = (await res.json()) as { site?: SitePageData };
      if (res.ok && data.site) {
        registerActiveSite({
          url: data.site.url,
          hostname: data.site.hostname,
          title: data.site.title,
          wordCount: data.site.wordCount,
        });
        pushBrowserPage(data.site, true);
      }
    } catch {
      // Keep current active site summary intact if refresh fails transiently
    } finally {
      setIsRefreshingSite(false);
    }
  }, [activeSite?.url, isRefreshingSite, pushBrowserPage, registerActiveSite]);

  const handleDeleteSavedSite = useCallback(
    (siteId: string) => {
      setSavedSites((prev) => {
        const target = prev.find((s) => s.id === siteId);
        if (target && activeSite?.url === target.url) {
          setActiveSite(null);
          setSitePage(null);
          setIsBrowserOpen(false);
        }
        return prev.filter((s) => s.id !== siteId);
      });
    },
    [activeSite?.url]
  );

  // Live countdown timer interval
  useEffect(() => {
    if (!activeTimer || activeTimer.isPaused || activeTimer.isFinished) {
      return;
    }
    const interval = window.setInterval(() => {
      setActiveTimer((prev) => {
        if (!prev || prev.isPaused || prev.isFinished) return prev;
        if (prev.remainingSeconds <= 1) {
          playTimerChime();
          return { ...prev, remainingSeconds: 0, isFinished: true };
        }
        return { ...prev, remainingSeconds: prev.remainingSeconds - 1 };
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeTimer?.id, activeTimer?.isPaused, activeTimer?.isFinished]);

  const activeSession = useMemo(() => {
    return sessions.find((s) => s.id === activeSessionId) ?? sessions[0];
  }, [activeSessionId, sessions]);

  const scrollRafRef = useRef<number | null>(null);
  const scrollToBottom = useCallback((instant = false) => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      messagesEndRef.current?.scrollIntoView({
        behavior: instant ? 'auto' : 'smooth',
        block: 'end',
      });
    });
  }, []);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  useEffect(() => {
    scrollToBottom(isSending);
  }, [activeSession?.messages.length, isSending, scrollToBottom]);

  const handleSpeakMessage = useCallback(
    (messageId: string, content: string, messageLang?: VoiceLanguage) => {
      void speak(messageId, content, messageLang ?? activeLanguageRef.current);
    },
    [speak]
  );

  const handleNewChat = useCallback(() => {
    stopSpeaking();
    const fresh = createSession(generateId('chat'));
    setSessions((prev) => [fresh, ...prev]);
    setActiveSessionId(fresh.id);
    setInputText('');
    setInterimTranscript('');
  }, [stopSpeaking]);

  const executeAssistantAction = useCallback(
    (action: AssistantAction, initiatedByVoice = false) => {
      switch (action.type) {
        case 'set_timer': {
          const seconds = action.durationSeconds ?? 60;
          setActiveTimer({
            id: generateId('timer'),
            label: action.label || 'Timer',
            remainingSeconds: seconds,
            totalSeconds: seconds,
            isPaused: false,
            isFinished: false,
          });
          return;
        }
        case 'add_note': {
          if (action.noteText) {
            const newNote: SavedNote = {
              id: generateId('note'),
              text: action.noteText,
              createdAt: Date.now(),
            };
            setNotes((prev) => [newNote, ...prev]);
          }
          return;
        }
        case 'schedule_message': {
          if (action.scheduledMessage) {
            const incoming = action.scheduledMessage;
            setScheduledMessages((prev) =>
              [incoming, ...prev.filter((i) => i.id !== incoming.id)].sort(
                (a, b) => a.scheduledFor - b.scheduledFor
              )
            );
          }
          return;
        }
        case 'app_control': {
          if (action.controlCommand === 'open_settings') {
            setIsSettingsOpen(true);
          } else if (action.controlCommand === 'lock_app') {
            if (settings.ownerPinEnabled) {
              stopSpeaking();
              setIsSettingsOpen(false);
              setIsHistoryOpen(false);
              setIsUnlocked(false);
            }
          } else if (action.controlCommand === 'new_chat') {
            handleNewChat();
          } else if (
            action.controlCommand === 'switch_language' &&
            action.targetLanguage
          ) {
            setActiveLanguage(action.targetLanguage);
            setSettings((prev) => ({
              ...prev,
              language: action.targetLanguage as VoiceLanguage,
            }));
          }
          return;
        }
        default: {
          if (action.targetUrl && !action.needsPhoneNumber) {
            // Flush sessions synchronously before any navigation so chat history is preserved
            saveSessions(sessionsRef.current);
            const hasLivePip = Boolean(pipWindowRef.current && !pipWindowRef.current.closed);
            const result = triggerActionLink(
              action.targetUrl,
              Boolean(action.openInNewTab),
              action.androidIntentUrl,
              initiatedByVoice,
              hasLivePip
            );
            setPendingLaunchAction(action);
            setLastLaunchedApp(action);
            setIsSideAiOpen(true);
            setLaunchNeedsManualTap(result.needsManualTap);
          }
        }
      }
    },
    [handleNewChat, settings.ownerPinEnabled, stopSpeaking]
  );

  const sendMessage = useCallback(
    async (
      rawText: string,
      languageOverride?: VoiceLanguage,
      initiatedByVoice = false,
      skipAppendUserMessage = false,
      skipLocalCommands = false
    ) => {
      const text = rawText.trim();
      const targetSession =
        sessionsRef.current.find((s) => s.id === activeSessionId) ??
        sessionsRef.current[0] ??
        activeSession;
      if (!text || isSending || !targetSession) return;

      const langToUse = languageOverride ?? activeLanguage;
      if (languageOverride && languageOverride !== activeLanguage) {
        setActiveLanguage(languageOverride);
      }

      const shouldSpeakReply = shouldAutoSpeakReply(initiatedByVoice, settings.autoSpeak);
      pendingVoiceInputRef.current = false;

      stopSpeaking();
      setInputText('');
      setInterimTranscript('');

      const sessionId = targetSession.id;
      const priorHistory = targetSession.messages
        .filter((m) => !m.isError)
        .map((m) => ({ role: m.role, content: m.content }));

      if (!skipAppendUserMessage) {
        const userMessage: ChatMessage = {
          id: generateId('msg'),
          role: 'user',
          content: text,
          timestamp: Date.now(),
          language: langToUse,
        };

        const updatedWithUser = sessionsRef.current.map((s) =>
          s.id === sessionId ? appendMessageToSession(s, userMessage) : s
        );
        sessionsRef.current = updatedWithUser;
        setSessions(updatedWithUser);
      }

      const hasExplicitUrl = Boolean(extractUrlFromMessage(text));
      const scheduledLocal = !skipLocalCommands
        ? parseScheduledMessageCommand(text, contacts, langToUse)
        : null;

      if (scheduledLocal && !hasExplicitUrl) {
        const assistantMessage: ChatMessage = {
          id: generateId('msg'),
          role: 'assistant',
          content: scheduledLocal.reply,
          timestamp: Date.now(),
          language: langToUse,
          action: scheduledLocal.action,
        };
        const updatedScheduled = sessionsRef.current.map((s) =>
          s.id === sessionId ? appendMessageToSession(s, assistantMessage) : s
        );
        sessionsRef.current = updatedScheduled;
        setSessions(updatedScheduled);
        executeAssistantAction(scheduledLocal.action, initiatedByVoice);
        if (shouldSpeakReply) {
          void speak(assistantMessage.id, assistantMessage.content, langToUse);
        }
        return;
      }

      const activeSpreadsheetMeta = activeSheet
        ? {
            spreadsheetId: activeSheet.spreadsheetId,
            title: activeSheet.title,
            tabName: activeSheet.activeTab,
          }
        : activeWorkbook
          ? {
              spreadsheetId: activeWorkbook.id,
              title: activeWorkbook.fileName,
              tabName: activeWorkbook.activeTab,
            }
          : null;
      const hasActiveSpreadsheet = Boolean(activeSpreadsheetMeta);

      const useSiteAgent =
        skipLocalCommands ||
        ((!hasActiveSpreadsheet || hasExplicitUrl) &&
          shouldRouteToSiteAgent(text, activeSite?.url, hasExplicitUrl));

      // Layer 1: Instant multilingual local command engine (skip when working on a website/URL
      // or when an active Google Sheet or local Excel/CSV file is being queried/edited)
      const isLikelySheetPrompt =
        /(?:sheet|excel|csv|xlsx|spreadsheet|register|hisab|kharcha|expense\s*sheet|budget|salary\s*sheet|attendance|marksheet|invoice|bill\s*sheet|price\s*list|customer\s*list|ગુગલ શીટ|શીટ|એક્સેલ|હિસાબ|ખર્ચ|બિલ|યાદી|शीट|एक्सेल|हिसाब|खर्च|बिल|लिस्ट)/i.test(
          text
        ) ||
        (hasActiveSpreadsheet &&
          /(?:file|download|row|cell|column|total|sum|avg|average|count|filter|add|update|edit|clear|delete|table|रो)/i.test(
            text
          ));
      if (!useSiteAgent && !isLikelySheetPrompt) {
        const localCommand = parseLocalVoiceCommand(text, contacts, langToUse);
        if (localCommand && !(hasActiveSpreadsheet && localCommand.action.type === 'add_note')) {
          const assistantMessage: ChatMessage = {
            id: generateId('msg'),
            role: 'assistant',
            content: localCommand.reply,
            timestamp: Date.now(),
            language: langToUse,
            action: localCommand.action,
          };

          const updatedLocal = sessionsRef.current.map((s) =>
            s.id === sessionId ? appendMessageToSession(s, assistantMessage) : s
          );
          sessionsRef.current = updatedLocal;
          setSessions(updatedLocal);

          executeAssistantAction(localCommand.action, initiatedByVoice);

          if (shouldSpeakReply) {
            void speak(assistantMessage.id, assistantMessage.content, langToUse);
          }
          return;
        }
      }

      // Layer 2: Fast SSE-streaming Gemini AI (autonomous Site Agent or live chat)
      setIsSending(true);

      const assistantMsgId = generateId('msg');
      let hasInsertedAssistant = false;
      let streamedText = '';
      let streamedAction: AssistantAction | undefined;
      let streamedSources: LiveSource[] | undefined;
      let fallbackActionReply = '';
      let streamError: string | null = null;

      const upsertAssistantMessage = (
        content: string,
        action?: AssistantAction,
        isError = false,
        sources?: LiveSource[],
        sheetAction?: PendingSheetAction,
        createdFile?: CreatedFileAttachment
      ) => {
        if (!hasInsertedAssistant) {
          hasInsertedAssistant = true;
          const nextMsg: ChatMessage = {
            id: assistantMsgId,
            role: 'assistant',
            content,
            timestamp: Date.now(),
            language: langToUse,
            action,
            sources,
            isError,
            ...(sheetAction
              ? { sheetAction, sheetActionStatus: 'pending' as const }
              : {}),
            ...(createdFile ? { createdFile } : {}),
          };
          const updatedInsert = sessionsRef.current.map((s) =>
            s.id === sessionId ? appendMessageToSession(s, nextMsg) : s
          );
          sessionsRef.current = updatedInsert;
          setSessions(updatedInsert);
        } else {
          const updatedPatch = sessionsRef.current.map((s) =>
            s.id === sessionId
              ? {
                  ...s,
                  updatedAt: Date.now(),
                  messages: s.messages.map((m) =>
                    m.id === assistantMsgId
                      ? {
                          ...m,
                          content,
                          action: action ?? m.action,
                          sources: sources ?? m.sources,
                          isError,
                          ...(sheetAction
                            ? { sheetAction, sheetActionStatus: 'pending' as const }
                            : {}),
                          ...(createdFile ? { createdFile } : {}),
                        }
                      : m
                  ),
                }
              : s
          );
          sessionsRef.current = updatedPatch;
          setSessions(updatedPatch);
        }
      };

      let workspaceContextText = '';
      if (hasWorkspaceAccessToken()) {
        const wsIntent = shouldFetchWorkspaceContext(text);
        const token = getGoogleAccessToken();
        if (token && (wsIntent.gmail || wsIntent.drive || wsIntent.calendar)) {
          try {
            const [emails, driveFiles, calendarEvents] = await Promise.all([
              wsIntent.gmail ? listGmailMessages(token, '', 10).catch(() => undefined) : Promise.resolve(undefined),
              wsIntent.drive ? listDriveFiles(token, '', 15).catch(() => undefined) : Promise.resolve(undefined),
              wsIntent.calendar ? listCalendarEvents(token, 12).catch(() => undefined) : Promise.resolve(undefined),
            ]);
            workspaceContextText = buildWorkspaceAiContext({
              emails,
              driveFiles,
              calendarEvents,
            });
          } catch {
            // Leave empty gracefully if token expired
          }
        }
      }

      const requestBody = JSON.stringify({
        message: text,
        history: priorHistory.slice(-8),
        language: langToUse,
        appName: settings.appName,
        contacts,
        activeSiteUrl: activeSite?.url,
        ...(activeSheet
          ? { sheetContext: buildSheetAiContext(activeSheet) }
          : activeWorkbook
            ? { sheetContext: buildWorkbookAiContext(activeWorkbook) }
            : {}),
        ...(workspaceContextText ? { workspaceContext: workspaceContextText } : {}),
        ...(sitePage?.isUserPasted && sitePage.url === activeSite?.url
          ? {
              userPastedText: sitePage.textContent,
              userPastedTitle: sitePage.title,
            }
          : {}),
      });

      const tryFallbackJsonChat = async (): Promise<boolean> => {
        const fbController = new AbortController();
        const fbTimer = window.setTimeout(() => fbController.abort(), 16000);
        try {
          const fbRes = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: requestBody,
            signal: fbController.signal,
          });
          const fbData = (await fbRes.json()) as {
            reply?: string;
            action?: AssistantAction;
            sources?: LiveSource[];
            activeSite?: ActiveSiteSummary;
            sitePage?: SitePageData;
            siteActionLog?: SiteActionStep[];
            openBrowser?: boolean;
            error?: string;
          };
          if (!fbRes.ok || (!fbData.reply && !fbData.action)) {
            if (fbData.error) streamError = fbData.error;
            return false;
          }
          if (fbData.activeSite) {
            registerActiveSite(fbData.activeSite);
          }
          if (fbData.sitePage) {
            pushBrowserPage(fbData.sitePage, false);
          }
          if (fbData.siteActionLog) {
            setSiteActionLog(fbData.siteActionLog);
          }
          if (fbData.openBrowser) {
            setIsBrowserOpen(true);
          }
          if (fbData.action) {
            streamedAction = fbData.action;
          }
          if (fbData.sources && fbData.sources.length > 0) {
            streamedSources = fbData.sources;
          }
          if (fbData.reply) {
            streamedText = fbData.reply;
          }
          let finalFbReply = streamedText || fbData.action?.label || 'Done.';
          let fbSheetProposal: PendingSheetAction | undefined;
          let fbCreatedFile: CreatedFileAttachment | undefined;
          if (fbData.reply) {
            const parsedCreate = parseCreateFileFromReply(fbData.reply);
            if (parsedCreate.spec) {
              const built = buildWorkbookFromSpec(parsedCreate.spec);
              setActiveSheet(null);
              persistWorkbook(built.workbook, true);
              fbCreatedFile = built.attachment;
              finalFbReply = parsedCreate.cleanReply || built.attachment.summary;
              streamedText = finalFbReply;
            }
          }
          if (!fbCreatedFile && activeSpreadsheetMeta && fbData.reply) {
            const parsedSheet = parseSheetActionFromReply(fbData.reply, activeSpreadsheetMeta);
            finalFbReply = parsedSheet.cleanReply || finalFbReply;
            fbSheetProposal = parsedSheet.proposal;
            streamedText = finalFbReply;
          }
          upsertAssistantMessage(
            finalFbReply,
            streamedAction,
            false,
            streamedSources,
            fbSheetProposal,
            fbCreatedFile
          );
          if (fbData.action) {
            executeAssistantAction(fbData.action, initiatedByVoice);
          }
          return true;
        } catch {
          return false;
        } finally {
          window.clearTimeout(fbTimer);
        }
      };

      if (useSiteAgent) {
        setIsAgentWorking(true);
        setAgentStatus('Starting live website work...');
        setAgentReply(null);
      }

      const streamController = new AbortController();
      const streamTimer = window.setTimeout(
        () => streamController.abort(),
        useSiteAgent ? 28000 : 20000
      );

      try {
        const response = await fetch(useSiteAgent ? '/api/site/agent' : '/api/chat/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: requestBody,
          signal: streamController.signal,
        });

        const contentType = response.headers.get('content-type') || '';

        if (!response.ok || !response.body || !contentType.includes('text/event-stream')) {
          let errText = 'Temporary connection issue with AI. Tap Retry below.';
          try {
            const errData = (await response.json()) as { error?: string };
            if (errData.error) errText = errData.error;
          } catch {
            // Keep default error message
          }
          if (response.status >= 500 || response.status === 0) {
            const recovered = await tryFallbackJsonChat();
            if (recovered) {
              if (shouldSpeakReply && streamedText.trim()) {
                void speak(assistantMsgId, streamedText.trim(), langToUse);
              }
              return;
            }
          }
          upsertAssistantMessage(streamError || errText, undefined, true);
          return;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const events = buffer.split('\n\n');
          buffer = events.pop() ?? '';

          for (const rawEvent of events) {
            const line = rawEvent
              .split('\n')
              .find((l) => l.startsWith('data:'));
            if (!line) continue;
            const jsonText = line.slice(5).trim();
            if (!jsonText) continue;

            let payload: {
              delta?: string;
              status?: string;
              action?: AssistantAction;
              sources?: LiveSource[];
              activeSite?: ActiveSiteSummary;
              sitePage?: SitePageData;
              siteActionLog?: SiteActionStep[];
              formDraft?: SiteFormDraft;
              openBrowser?: boolean;
              fallbackReply?: string;
              error?: string;
              done?: boolean;
            };
            try {
              payload = JSON.parse(jsonText);
            } catch {
              continue;
            }

            if (payload.error) {
              streamError = payload.error;
              break;
            }

            if (payload.status) {
              setAgentStatus(payload.status);
            }
            if (payload.activeSite) {
              registerActiveSite(payload.activeSite);
            }
            if (payload.sitePage) {
              pushBrowserPage(payload.sitePage, false);
            }
            if (payload.siteActionLog) {
              setSiteActionLog(payload.siteActionLog);
            }
            if (payload.formDraft) {
              setSiteFormDraft(payload.formDraft);
            }
            if (payload.openBrowser) {
              setIsBrowserOpen(true);
            }

            if (payload.sources && payload.sources.length > 0) {
              streamedSources = payload.sources;
            }

            if (payload.action && !streamedAction) {
              streamedAction = payload.action;
              fallbackActionReply = payload.fallbackReply || '';
              upsertAssistantMessage(
                streamedText || fallbackActionReply || payload.action.label,
                streamedAction,
                false,
                streamedSources
              );
              executeAssistantAction(streamedAction, initiatedByVoice);
            }

            if (payload.delta) {
              streamedText += payload.delta;
              if (useSiteAgent) {
                setAgentReply(streamedText);
              }
              const displayStreamText = stripStreamingCreateFile(
                hasActiveSpreadsheet
                  ? stripStreamingSheetAction(streamedText)
                  : streamedText
              );
              upsertAssistantMessage(displayStreamText, streamedAction, false, streamedSources);
              scrollToBottom(true);
            }
          }

          if (streamError) break;
        }

        if (streamError && !streamedText.trim() && !streamedAction) {
          const recovered = await tryFallbackJsonChat();
          if (!recovered) {
            upsertAssistantMessage(streamError, undefined, true);
            return;
          }
        }

        const finalReply = (streamedText.trim() || fallbackActionReply.trim());
        if (!finalReply) {
          const recovered = await tryFallbackJsonChat();
          if (!recovered) {
            upsertAssistantMessage(
              streamError || 'AI server is busy for a moment. Tap Retry below.',
              undefined,
              true
            );
            return;
          }
        }

        let resolvedReply = (streamedText.trim() || fallbackActionReply.trim());
        let sheetProposal: PendingSheetAction | undefined;
        let createdFileAttachment: CreatedFileAttachment | undefined;
        if (streamedText.trim()) {
          const parsedCreate = parseCreateFileFromReply(streamedText);
          if (parsedCreate.spec) {
            const built = buildWorkbookFromSpec(parsedCreate.spec);
            setActiveSheet(null);
            persistWorkbook(built.workbook, true);
            createdFileAttachment = built.attachment;
            resolvedReply = parsedCreate.cleanReply || built.attachment.summary;
            upsertAssistantMessage(
              resolvedReply,
              streamedAction,
              false,
              streamedSources,
              undefined,
              createdFileAttachment
            );
          } else if (activeSpreadsheetMeta) {
            const parsedSheet = parseSheetActionFromReply(streamedText, activeSpreadsheetMeta);
            resolvedReply = parsedSheet.cleanReply || resolvedReply;
            sheetProposal = parsedSheet.proposal;
            upsertAssistantMessage(
              resolvedReply,
              streamedAction,
              false,
              streamedSources,
              sheetProposal
            );
          } else if (!hasInsertedAssistant && resolvedReply) {
            upsertAssistantMessage(resolvedReply, streamedAction, false, streamedSources);
          }
        } else if (!hasInsertedAssistant && resolvedReply) {
          upsertAssistantMessage(resolvedReply, streamedAction, false, streamedSources);
        }

        if (shouldSpeakReply && resolvedReply) {
          void speak(assistantMsgId, resolvedReply, langToUse);
        }
      } catch {
        if (!streamedText.trim()) {
          const recovered = await tryFallbackJsonChat();
          if (recovered) {
            if (shouldSpeakReply && streamedText.trim()) {
              void speak(assistantMsgId, streamedText.trim(), langToUse);
            }
            return;
          }
          upsertAssistantMessage(
            navigator.onLine
              ? 'Connection timed out while contacting AI. Tap Retry below.'
              : 'You appear to be offline. Reconnect to the internet and tap Retry.',
            undefined,
            true
          );
        }
      } finally {
        window.clearTimeout(streamTimer);
        setIsSending(false);
        setIsAgentWorking(false);
        setAgentStatus(null);
      }
    },
    [
      activeLanguage,
      activeSession,
      activeSessionId,
      activeSheet,
      activeWorkbook,
      activeSite?.url,
      contacts,
      executeAssistantAction,
      isSending,
      persistWorkbook,
      pushBrowserPage,
      registerActiveSite,
      scrollToBottom,
      settings.appName,
      settings.autoSpeak,
      sitePage,
      speak,
      stopSpeaking,
    ]
  );

  sendMessageRef.current = sendMessage;

  const handleResolveContactPhone = useCallback(
    (
      messageId: string,
      contactName: string,
      rawPhone: string,
      originalAction: AssistantAction
    ) => {
      const normalized = normalizePhoneNumber(rawPhone);
      if (normalized.replace(/\D/g, '').length < 3) return;

      // Save to Quick Contacts permanently
      setContacts((prev) => {
        const existingIdx = prev.findIndex(
          (c) => c.name.trim().toLowerCase() === contactName.trim().toLowerCase()
        );
        if (existingIdx >= 0) {
          const copy = [...prev];
          copy[existingIdx] = { ...copy[existingIdx], phone: normalized };
          return copy;
        }
        return [
          ...prev,
          { id: generateId('contact'), name: contactName.trim(), phone: normalized },
        ];
      });

      const isWhatsApp = originalAction.type === 'send_whatsapp';
      const isSms = originalAction.type === 'send_sms';
      const waDigits = formatWhatsAppDigits(normalized);
      const waQuery = originalAction.messageText
        ? `?text=${encodeURIComponent(originalAction.messageText)}`
        : '';
      const smsQuery = originalAction.messageText
        ? `?body=${encodeURIComponent(originalAction.messageText)}`
        : '';

      const waUrl = `https://wa.me/${waDigits}${waQuery}`;
      const resolvedAction: AssistantAction = isWhatsApp
        ? {
            ...originalAction,
            label: `WhatsApp ${contactName}`,
            subtitle: originalAction.messageText
              ? `"${originalAction.messageText}"`
              : normalized,
            phoneNumber: normalized,
            targetUrl: waUrl,
            androidIntentUrl: buildAndroidIntentUrl(waUrl, 'com.whatsapp'),
            openInNewTab: true,
            needsPhoneNumber: false,
          }
        : isSms
          ? {
              ...originalAction,
              label: `Message ${contactName}`,
              subtitle: originalAction.messageText
                ? `"${originalAction.messageText}"`
                : normalized,
              phoneNumber: normalized,
              targetUrl: `sms:${normalized}${smsQuery}`,
              openInNewTab: false,
              needsPhoneNumber: false,
            }
          : {
              ...originalAction,
              label: `Call ${contactName}`,
              subtitle: normalized,
              phoneNumber: normalized,
              targetUrl: `tel:${normalized}`,
              openInNewTab: false,
              needsPhoneNumber: false,
            };

      // Update the chat message card to show the resolved one-tap button
      setSessions((prev) =>
        prev.map((session) => ({
          ...session,
          messages: session.messages.map((msg) =>
            msg.id === messageId
              ? {
                  ...msg,
                  content: isWhatsApp
                    ? `Synced ${contactName} (${normalized}) and opening WhatsApp.`
                    : isSms
                      ? `Synced ${contactName} (${normalized}) and opening Messages.`
                      : `Synced ${contactName} (${normalized}) and calling now.`,
                  action: resolvedAction,
                }
              : msg
          ),
        }))
      );

      executeAssistantAction(resolvedAction);
    },
    [executeAssistantAction]
  );

  const handleVoiceTranscript = useCallback(
    (transcript: string, isFinal: boolean) => {
      if (isFinal) {
        setInterimTranscript('');
        if (settings.autoSendVoice) {
          void sendMessageRef.current(transcript, undefined, true);
        } else {
          pendingVoiceInputRef.current = true;
          setInputText((prev) =>
            prev.trim() ? `${prev.trim()} ${transcript}` : transcript
          );
          textareaRef.current?.focus();
        }
      } else {
        setInterimTranscript(transcript);
      }
    },
    [settings.autoSendVoice]
  );

  const isQuickVoiceCommand = useCallback((candidate: string) => {
    return Boolean(
      parseLocalVoiceCommand(candidate, contactsRef.current, activeLanguageRef.current)
    );
  }, []);

  const {
    isListening,
    isTranscribing,
    voiceError,
    toggleListening,
    stopListening,
    clearVoiceError,
  } = useVoiceInput({
    language: activeLanguage,
    onTranscript: handleVoiceTranscript,
    isQuickCommand: isQuickVoiceCommand,
  });

  // Auto-start microphone once when opened from the "Speak Command Now" Home Screen shortcut
  const autoVoiceTriggeredRef = useRef(false);
  useEffect(() => {
    if (isUnlocked && launchModeRef.current.voice && !autoVoiceTriggeredRef.current) {
      autoVoiceTriggeredRef.current = true;
      toggleListening();
    }
  }, [isUnlocked, toggleListening]);

  const closeFloatingPip = useCallback(() => {
    const win = pipWindowRef.current;
    pipWindowRef.current = null;
    if (win && !win.closed) {
      try {
        win.close();
      } catch {
        // Ignore close errors
      }
    }
    setIsPipOpen(false);
  }, []);

  const syncFloatingPipDom = useCallback(() => {
    const pipWin = pipWindowRef.current;
    if (!pipWin || pipWin.closed) return;
    const doc = pipWin.document;
    const labels = getSideActionLabels(activeLanguage);
    const currentMsgs =
      sessionsRef.current.find((s) => s.id === activeSessionId)?.messages ?? [];
    const lastReply =
      [...currentMsgs].reverse().find((m) => m.role === 'assistant')?.content ?? '';

    const replyEl = doc.getElementById('pip-reply');
    if (replyEl) {
      replyEl.textContent = isListening
        ? labels.listening
        : lastReply
          ? lastReply.slice(0, 320)
          : labels.emptyReply;
    }
    const badgeEl = doc.getElementById('pip-badge');
    if (badgeEl) {
      badgeEl.textContent = isListening ? 'LIVE' : isSending ? '...' : 'READY';
    }
    const micBtn = doc.getElementById('pip-mic');
    if (micBtn) {
      micBtn.className = isListening ? 'mic active' : 'mic';
      micBtn.setAttribute('aria-label', labels.micLabel);
    }
    const inputEl = doc.getElementById('pip-input') as HTMLInputElement | null;
    if (inputEl) {
      inputEl.placeholder = labels.askPlaceholder;
    }
    const lastAppWrap = doc.getElementById('pip-last-app');
    if (lastAppWrap) {
      lastAppWrap.textContent = '';
      if (lastLaunchedApp?.targetUrl) {
        const nameSpan = doc.createElement('span');
        nameSpan.textContent = lastLaunchedApp.label;
        const link = doc.createElement('a');
        link.href = lastLaunchedApp.targetUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = labels.openLastApp;
        lastAppWrap.appendChild(nameSpan);
        lastAppWrap.appendChild(link);
        lastAppWrap.style.display = 'flex';
      } else {
        lastAppWrap.style.display = 'none';
      }
    }
  }, [activeLanguage, activeSessionId, isListening, isSending, lastLaunchedApp]);

  const openFloatingPip = useCallback(async () => {
    setPipNotice(null);
    if (!supportsDocumentPip()) {
      setIsSideAiOpen(true);
      setIsSideAiExpanded(true);
      return;
    }
    if (pipWindowRef.current && !pipWindowRef.current.closed) {
      pipWindowRef.current.focus();
      setIsPipOpen(true);
      syncFloatingPipDom();
      return;
    }
    try {
      const pipApi = (
        window as unknown as {
          documentPictureInPicture: {
            requestWindow: (opts: { width: number; height: number }) => Promise<Window>;
          };
        }
      ).documentPictureInPicture;
      const pipWin = await pipApi.requestWindow({ width: 320, height: 340 });
      pipWindowRef.current = pipWin;

      const doc = pipWin.document;
      doc.title = `${settings.appName} — Side AI`;
      const style = doc.createElement('style');
      style.textContent = buildPipWindowCss();
      doc.head.appendChild(style);

      doc.body.textContent = '';
      const hdr = doc.createElement('div');
      hdr.className = 'hdr';
      const brand = doc.createElement('span');
      brand.className = 'brand';
      brand.textContent = `${settings.appName} · Side AI`;
      const badge = doc.createElement('span');
      badge.id = 'pip-badge';
      badge.className = 'badge';
      badge.textContent = 'READY';
      hdr.appendChild(brand);
      hdr.appendChild(badge);

      const body = doc.createElement('div');
      body.className = 'body';
      const lastApp = doc.createElement('div');
      lastApp.id = 'pip-last-app';
      lastApp.className = 'last-app';
      lastApp.style.display = 'none';
      const reply = doc.createElement('div');
      reply.id = 'pip-reply';
      reply.className = 'reply';
      body.appendChild(lastApp);
      body.appendChild(reply);

      const form = doc.createElement('form');
      form.className = 'ftr';
      const micBtn = doc.createElement('button');
      micBtn.type = 'button';
      micBtn.id = 'pip-mic';
      micBtn.className = 'mic';
      micBtn.textContent = '🎤';
      micBtn.addEventListener('click', () => {
        toggleListening();
      });

      const input = doc.createElement('input');
      input.type = 'text';
      input.id = 'pip-input';

      const sendBtn = doc.createElement('button');
      sendBtn.type = 'submit';
      sendBtn.className = 'send';
      sendBtn.textContent = 'Send';

      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const text = input.value.trim();
        if (!text) return;
        input.value = '';
        void sendMessageRef.current(text, undefined, false);
      });

      form.appendChild(micBtn);
      form.appendChild(input);
      form.appendChild(sendBtn);

      doc.body.appendChild(hdr);
      doc.body.appendChild(body);
      doc.body.appendChild(form);

      pipWin.addEventListener('pagehide', () => {
        pipWindowRef.current = null;
        setIsPipOpen(false);
      });

      setIsPipOpen(true);
      setIsSideAiOpen(true);
      syncFloatingPipDom();
    } catch {
      setPipNotice(
        activeLanguage === 'gu-IN'
          ? 'Floating window આ બ્રાઉઝરમાં ઉપલબ્ધ નથી — નીચે Split Screen રીત જુઓ.'
          : activeLanguage === 'hi-IN'
            ? 'Floating window इस ब्राउज़र में उपलब्ध नहीं है — नीचे Split Screen तरीका देखें।'
            : 'Floating window is unavailable in this browser — see the Split Screen guide below.'
      );
      setIsSideAiOpen(true);
      setIsSideAiExpanded(true);
    }
  }, [activeLanguage, settings.appName, syncFloatingPipDom, toggleListening]);

  useEffect(() => {
    if (isPipOpen) {
      syncFloatingPipDom();
    }
  }, [isPipOpen, isListening, isSending, lastLaunchedApp, sessions, activeSessionId, syncFloatingPipDom]);

  useEffect(() => {
    return () => {
      closeFloatingPip();
    };
  }, [closeFloatingPip]);

  const handleWakeCommand = useCallback((commandText: string) => {
    void sendMessageRef.current(commandText, undefined, true);
  }, []);

  const handleDisableWakeWord = useCallback(() => {
    setSettings((prev) => ({ ...prev, wakeWordEnabled: false }));
  }, []);

  const {
    isActiveListening: isWakeListening,
    isAwaitingCommand: isWakeAwaiting,
    wakeError,
    clearWakeError,
  } = useWakeWord({
    enabled: isUnlocked && settings.wakeWordEnabled,
    paused: isListening || isTranscribing || Boolean(speakingMessageId) || isSending,
    language: activeLanguage,
    appName: settings.appName,
    onCommand: handleWakeCommand,
    onDisableRequested: handleDisableWakeWord,
  });

  const toggleWakeWordMode = () => {
    clearWakeError();
    if (isListening) stopListening();
    setSettings((prev) => ({ ...prev, wakeWordEnabled: !prev.wakeWordEnabled }));
  };

  const handleLanguageChange = (nextLang: VoiceLanguage) => {
    if (isListening) {
      stopListening();
    }
    setActiveLanguage(nextLang);
    setSettings((prev) => ({ ...prev, language: nextLang }));
  };

  const handleDeleteSession = (sessionId: string) => {
    stopSpeaking();
    setSessions((prev) => {
      const remaining = deleteSessionById(prev, sessionId);
      if (remaining.length === 0) {
        const fresh = createSession(generateId('chat'));
        setActiveSessionId(fresh.id);
        return [fresh];
      }
      if (sessionId === activeSessionId) {
        setActiveSessionId(remaining[0].id);
      }
      return remaining;
    });
  };

  const handleClearAllHistory = () => {
    stopSpeaking();
    const fresh = createSession(generateId('chat'));
    setSessions([fresh]);
    setActiveSessionId(fresh.id);
  };

  const handleSaveSettings = (
    updated: AppSettings,
    updatedContacts: SavedContact[]
  ) => {
    const safeUpdated = mergeOwnerProtectedSettings(settings, updated, isOwner);
    setSettings(safeUpdated);
    setContacts(updatedContacts);
    setActiveLanguage(safeUpdated.language);
  };

  const handleFormSubmit = (event: FormEvent) => {
    event.preventDefault();
    const wasVoice =
      isListening || Boolean(interimTranscript.trim()) || pendingVoiceInputRef.current;
    pendingVoiceInputRef.current = false;
    if (isListening) stopListening();
    const textToSend = (inputText || interimTranscript).trim();
    if (textToSend) {
      void sendMessage(textToSend, undefined, wasVoice);
    }
  };

  const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      const wasVoice =
        isListening || Boolean(interimTranscript.trim()) || pendingVoiceInputRef.current;
      pendingVoiceInputRef.current = false;
      if (isListening) stopListening();
      const textToSend = (inputText || interimTranscript).trim();
      if (textToSend) {
        void sendMessage(textToSend, undefined, wasVoice);
      }
    }
  };

  const handleLockApp = () => {
    if (!settings.ownerPinEnabled) return;
    stopSpeaking();
    stopListening();
    setIsSettingsOpen(false);
    setIsHistoryOpen(false);
    setIsUnlocked(false);
  };

  const handleRetryMessage = useCallback((errorMessageId: string) => {
    const current = sessionsRef.current.find((s) => s.id === activeSessionId) ?? sessionsRef.current[0];
    if (!current) return;
    const errIdx = current.messages.findIndex((m) => m.id === errorMessageId);
    if (errIdx <= 0) return;
    for (let i = errIdx - 1; i >= 0; i--) {
      if (current.messages[i].role === 'user') {
        const promptText = current.messages[i].content;
        const promptLang = current.messages[i].language;
        const cleanedMessages = current.messages.filter((m) => m.id !== errorMessageId);
        // Update ref synchronously so sendMessage skips the removed error bubble cleanly
        sessionsRef.current = sessionsRef.current.map((s) =>
          s.id === current.id ? { ...s, messages: cleanedMessages } : s
        );
        setSessions(sessionsRef.current);
        void sendMessageRef.current(promptText, promptLang, false, true);
        return;
      }
    }
  }, [activeSessionId]);

  if (legalDoc) {
    return (
      <LegalPage
        doc={legalDoc}
        appName={settings.appName}
        customLogo={settings.customLogo}
        onNavigate={navigateLegal}
      />
    );
  }

  if (!isUnlocked) {
    return (
      <PinLockScreen
        appName={settings.appName}
        customLogo={settings.customLogo}
        expectedPin={settings.pin}
        festivalTheme={activeFestival}
        onUnlock={() => setIsUnlocked(true)}
      />
    );
  }

  const currentLangOption = getLanguageOption(activeLanguage);
  const displayedInput = interimTranscript
    ? inputText.trim()
      ? `${inputText.trim()} ${interimTranscript}`
      : interimTranscript
    : inputText;
  const messages = activeSession?.messages ?? [];
  let lastAssistantReply = '';
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i].role === 'assistant' && !messages[i].isError) {
      lastAssistantReply = messages[i].content;
      break;
    }
  }

  return (
    <div className="h-dvh w-full festive-bg text-[#F4F6FA] flex overflow-hidden">
      {/* Persistent Desktop Sidebar + Mobile Drawer */}
      <HistorySidebar
        appName={settings.appName}
        customLogo={settings.customLogo}
        festivalTheme={activeFestival}
        sessions={sessions}
        activeSessionId={activeSession?.id ?? ''}
        isMobileOpen={isHistoryOpen}
        onCloseMobile={() => setIsHistoryOpen(false)}
        onSelectSession={(id) => {
          stopSpeaking();
          setActiveSessionId(id);
        }}
        onNewChat={handleNewChat}
        onDeleteSession={handleDeleteSession}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      {/* Main Chat Column */}
      <div className="flex-1 flex flex-col min-w-0 h-full relative overflow-hidden">
        {/* Compact Top Bar (56px / h-14) */}
        <header
          className={`h-14 sm:h-16 px-3 ${
            isBrowserOpen ? 'sm:px-3.5' : 'sm:px-6'
          } border-b festive-header flex items-center justify-between gap-2 shrink-0 z-20 overflow-hidden`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setIsHistoryOpen(true)}
              aria-label="Open chat history"
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-1.5 rounded-xl text-[#CBD5E1] hover:text-[#F4DE96] hover:bg-[#101E3D] flex items-center justify-center transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>

            <BrandLogo
              key={settings.customLogo ?? 'header-logo'}
              customLogo={settings.customLogo}
              appName={settings.appName}
              festivalTheme={activeFestival}
              size="sm"
              className="lg:hidden"
            />

            <div className="min-w-0">
              <h1
                className="lg:hidden text-[15px] font-bold tracking-[0.06em] festive-accent-text truncate"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {settings.appName}
              </h1>
              <h1 className="hidden lg:block text-sm font-semibold text-[#E2E8F0] truncate">
                {activeSession && activeSession.messages.length > 0
                  ? activeSession.title
                  : 'Voice Assistant'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {speakingMessageId && (
              <button
                type="button"
                onClick={stopSpeaking}
                aria-label="Stop speaking"
                className="min-h-[40px] px-2.5 rounded-xl bg-[#D4AF37]/18 border border-[#D4AF37]/40 text-xs font-medium text-[#F4DE96] flex items-center gap-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
              >
                <VolumeX className="w-4 h-4" aria-hidden="true" />
                {!isBrowserOpen && <span className="hidden sm:inline">Stop Audio</span>}
              </button>
            )}

            <button
              type="button"
              onClick={toggleWakeWordMode}
              aria-pressed={settings.wakeWordEnabled}
              aria-label={
                settings.wakeWordEnabled
                  ? 'Turn off Mr Solanki hands-free wake word'
                  : 'Turn on Mr Solanki hands-free wake word'
              }
              className={`min-h-[44px] min-w-[44px] ${
                isBrowserOpen ? 'px-0' : 'sm:px-3.5'
              } rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158] ${
                settings.wakeWordEnabled
                  ? 'bg-[#D4AF37]/20 border-[#E5C158] text-[#F4DE96]'
                  : 'border-[#1E325D] text-[#CBD5E1] hover:text-[#F4DE96] hover:bg-[#101E3D]'
              }`}
            >
              <Radio className="w-4 h-4" aria-hidden="true" />
              {!isBrowserOpen && (
                <span className="hidden md:inline">
                  {settings.wakeWordEnabled ? 'Wake On' : 'Wake Word'}
                </span>
              )}
            </button>

            {!isBrowserOpen && (
              <PWAInstallButton
                appName={settings.appName}
                customLogo={settings.customLogo}
                language={activeLanguage}
                festivalTheme={activeFestival}
                variant="header"
              />
            )}

            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              aria-label="Open app settings"
              className={`min-h-[44px] min-w-[44px] ${
                isBrowserOpen ? 'px-0' : 'sm:px-3.5'
              } rounded-xl text-[#CBD5E1] hover:text-[#F4DE96] hover:bg-[#101E3D] flex items-center justify-center gap-2 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]`}
            >
              <Settings className="w-[18px] h-[18px]" aria-hidden="true" />
              {!isBrowserOpen && <span className="hidden sm:inline">Settings</span>}
            </button>

            {settings.ownerPinEnabled && (
              <button
                type="button"
                onClick={handleLockApp}
                aria-label="Lock app with PIN"
                className={`min-h-[44px] min-w-[44px] ${
                  isBrowserOpen ? 'px-0' : 'sm:px-3.5'
                } rounded-xl border border-[#D4AF37]/25 text-[#F4DE96] hover:bg-[#13254B] flex items-center justify-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]`}
              >
                <Lock className="w-4 h-4" aria-hidden="true" />
                {!isBrowserOpen && <span className="hidden sm:inline">Lock</span>}
              </button>
            )}
          </div>
        </header>

        <OfflineIndicator />

        {/* Hands-Free "Mr Solanki" Wake Word Status Bar */}
        {(settings.wakeWordEnabled || wakeError) && (
          <div
            role="status"
            aria-live="polite"
            data-testid="wake-word-banner"
            className={`px-4 py-2 border-b text-xs flex items-center justify-between gap-3 shrink-0 ${
              wakeError
                ? 'bg-rose-950/40 border-rose-400/35 text-rose-200'
                : isWakeAwaiting
                  ? 'bg-[#2A1D07] border-[#E5C158]/60 text-[#F4DE96]'
                  : 'bg-[#0C1936] border-[#D4AF37]/25 text-[#CBD5E1]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Radio className="w-3.5 h-3.5 text-[#E5C158] shrink-0" aria-hidden="true" />
              <span className="truncate">
                {wakeError
                  ? wakeError
                  : isWakeAwaiting
                    ? 'Mr Solanki is listening — speak your command now...'
                    : isWakeListening
                      ? 'Hands-free active · Say "Mr Solanki" followed by any command'
                      : 'Hands-free "Mr Solanki" ready'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                clearWakeError();
                setSettings((prev) => ({ ...prev, wakeWordEnabled: false }));
              }}
              className="min-h-[30px] px-2.5 rounded-lg border border-[#D4AF37]/30 text-[11px] font-medium text-[#F4DE96] hover:bg-[#14274E] whitespace-nowrap shrink-0"
            >
              {wakeError ? 'Dismiss' : 'Turn Off'}
            </button>
          </div>
        )}

        <LiveTimerBanner
          timer={activeTimer}
          onTogglePause={() =>
            setActiveTimer((prev) =>
              prev ? { ...prev, isPaused: !prev.isPaused } : null
            )
          }
          onDismiss={() => setActiveTimer(null)}
        />

        <DueMessageBanner
          items={scheduledMessages.filter(
            (i) =>
              isScheduledMessageDue(i, scheduleClockTs) &&
              !(
                i.deliveryMode === 'cloud_api' &&
                (i.autoSendStatus === 'queued' || i.autoSendStatus === 'sending')
              )
          )}
          onSendNow={(item) => {
            const action = buildScheduledLaunchAction(item);
            if (item.channel === 'other' && item.message) {
              void navigator.clipboard?.writeText(item.message).catch(() => {});
            }
            if (action.targetUrl) {
              triggerActionLink(
                action.targetUrl,
                Boolean(action.openInNewTab),
                action.androidIntentUrl,
                false
              );
              setPendingLaunchAction(action);
              setLaunchNeedsManualTap(false);
            }
            setScheduledMessages((prev) =>
              prev.map((s) =>
                s.id === item.id ? { ...s, status: 'sent', sentAt: Date.now() } : s
              )
            );
          }}
          onSnooze={(id, mins) => {
            const nextTime = Date.now() + mins * 60_000;
            setScheduledMessages((prev) =>
              prev.map((s) =>
                s.id === id
                  ? { ...s, scheduledFor: nextTime, notifiedAt: undefined, status: 'pending' }
                  : s
              )
            );
          }}
          onMarkSent={(id) => {
            setScheduledMessages((prev) =>
              prev.map((s) =>
                s.id === id ? { ...s, status: 'sent', sentAt: Date.now() } : s
              )
            );
          }}
          onOpenManager={() => setIsScheduleModalOpen(true)}
        />

        {/* Scrollable Conversation Area */}
        <main className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 festive-wash">
          <div className="max-w-3xl mx-auto w-full">
            {messages.length === 0 ? (
              <div className="min-h-[58dvh] flex flex-col items-center justify-center text-center py-6">
                <BrandLogo
                  key={settings.customLogo ?? 'hero-logo'}
                  customLogo={settings.customLogo}
                  appName={settings.appName}
                  festivalTheme={activeFestival}
                  size="xl"
                  className="mb-5"
                />

                {activeFestival.id !== 'default' && (
                  <p
                    data-testid="festival-greeting-banner"
                    className="mb-3 px-3.5 py-1 rounded-full text-xs font-semibold border tracking-wide"
                    style={{
                      backgroundColor: activeFestival.surface,
                      borderColor: activeFestival.accent,
                      color: activeFestival.accentLight,
                      boxShadow: `0 0 18px ${activeFestival.glowRgba}`,
                    }}
                  >
                    {activeLanguage === 'gu-IN'
                      ? activeFestival.greeting.gu
                      : activeLanguage === 'hi-IN'
                        ? activeFestival.greeting.hi
                        : activeFestival.greeting.en}
                  </p>
                )}

                <h2
                  className="text-2xl sm:text-3xl font-bold tracking-[0.12em] festive-accent-text text-balance"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {settings.appName}
                </h2>

                <p className="mt-2.5 text-sm sm:text-base text-[#CBD5E1] max-w-md leading-relaxed">
                  Get live weather, gold/silver rates, news, cricket scores, currency, crypto,
                  or connect any website link and work directly on it in English, ગુજરાતી, or हिन्दी.
                </p>

                <div className="mt-8 w-full grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
                  {STARTER_PROMPTS.map((item) => (
                    <button
                      key={item.prompt}
                      type="button"
                      onClick={() => void sendMessage(item.prompt, item.language)}
                      className="p-4 rounded-2xl bg-[#0B152C] border border-[#1E325D] hover:border-[#D4AF37]/45 hover:bg-[#0F1D3A] transition-all duration-150 flex flex-col justify-between gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
                    >
                      <span className="text-xs font-semibold text-[#E5C158]">
                        {item.label}
                      </span>
                      <span className="text-sm text-[#E2E8F0] leading-snug">
                        &ldquo;{item.prompt}&rdquo;
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-5 pb-2" data-testid="message-list">
                {messages.map((message) => (
                  <MessageBubble
                    key={message.id}
                    message={message}
                    appName={settings.appName}
                    customLogo={settings.customLogo}
                    isSpeaking={speakingMessageId === message.id}
                    isLoadingSpeech={loadingMessageId === message.id}
                    onSpeak={handleSpeakMessage}
                    onRetry={handleRetryMessage}
                    onResolveContactPhone={handleResolveContactPhone}
                    onOpenSchedules={() => setIsScheduleModalOpen(true)}
                    onConfirmSheetAction={(id, act) => void handleConfirmChatSheetAction(id, act)}
                    onCancelSheetAction={handleCancelChatSheetAction}
                    onDownloadCreatedFileXlsx={handleDownloadWorkbookXlsx}
                    onDownloadCreatedFileCsv={handleDownloadWorkbookCsv}
                    onOpenCreatedFile={handleOpenSavedWorkbook}
                  />
                ))}

                {isSending &&
                  (messages.length === 0 ||
                    messages[messages.length - 1].role === 'user') && (
                    <div className="flex items-start gap-3" role="status" aria-live="polite">
                      <BrandLogo
                        customLogo={settings.customLogo}
                        appName={settings.appName}
                        size="xs"
                        className="mt-0.5"
                      />
                      <div className="px-4 py-3 rounded-2xl rounded-tl-md bg-[#0C1730] border border-[#1E325D] text-sm text-[#CBD5E1] flex items-center gap-2.5">
                        <Loader2
                          className="w-4 h-4 animate-spin text-[#E5C158]"
                          aria-hidden="true"
                        />
                        <span>Thinking...</span>
                      </div>
                    </div>
                  )}

                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
        </main>

        {/* Bottom Thumb-Zone Voice & Chat Composer */}
        <footer className="shrink-0 border-t festive-footer px-3 sm:px-6 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="max-w-3xl mx-auto w-full space-y-2">
            {/* Instant One-Tap Quick-Launch Bar (guarantees native app launch even if browser blocked voice popup) */}
            {pendingLaunchAction && pendingLaunchAction.targetUrl && (() => {
              const launchTarget = getBestLaunchTarget(pendingLaunchAction);
              const helperLine = launchNeedsManualTap
                ? activeLanguage === 'gu-IN'
                  ? 'એપ ખોલવા અહીં 1 વાર ટચ કરો'
                  : activeLanguage === 'hi-IN'
                    ? 'ऐप खोलने के लिए यहाँ 1 बार टैप करें'
                    : 'Tap once to open app directly'
                : activeLanguage === 'gu-IN'
                  ? 'જો એપ ન ખૂલી હોય તો અહીં ટચ કરો'
                  : activeLanguage === 'hi-IN'
                    ? 'अगर ऐप न खुला हो तो यहाँ टैप करें'
                    : "Tap if it didn't open automatically";
              return (
                <div
                  data-testid="quick-launch-bar"
                  role="region"
                  aria-label="Quick app launch"
                  className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl border transition-colors ${
                    launchNeedsManualTap
                      ? 'bg-[#1A2F5E] border-[#E5C158] shadow-[0_0_20px_rgba(212,175,55,0.22)]'
                      : 'bg-[#13254B] border-[#E5C158]/55'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-semibold text-[#F4DE96] truncate">
                      {pendingLaunchAction.label}
                    </p>
                    <p className="text-[11px] sm:text-xs text-[#E2E8F0] truncate">
                      {helperLine}
                    </p>
                  </div>

                  <button
                    type="button"
                    data-testid="quick-launch-float-ai-btn"
                    onClick={() => {
                      if (supportsDocumentPip()) {
                        void openFloatingPip();
                      } else {
                        setIsSideAiOpen(true);
                        setIsSideAiExpanded(true);
                      }
                    }}
                    className="min-h-[44px] px-3 rounded-xl border border-[#E5C158]/50 bg-[#0B152C] text-[#F4DE96] text-xs font-semibold whitespace-nowrap shrink-0 hover:bg-[#14274E] active:scale-95 transition-transform"
                  >
                    Side AI
                  </button>

                  <a
                    href={launchTarget.url}
                    target={launchTarget.openInNewTab ? '_blank' : undefined}
                    rel={launchTarget.openInNewTab ? 'noopener noreferrer' : undefined}
                    onClick={() => {
                      setPendingLaunchAction(null);
                      setLaunchNeedsManualTap(false);
                    }}
                    className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:brightness-105 active:scale-95 transition-transform"
                  >
                    <span>
                      {pendingLaunchAction.type === 'make_call'
                        ? 'Call Now'
                        : pendingLaunchAction.type === 'send_whatsapp'
                          ? 'Open WhatsApp'
                          : pendingLaunchAction.type === 'send_sms'
                            ? 'Send Message'
                            : 'Open Now'}
                    </span>
                    <ExternalLink className="w-4 h-4" aria-hidden="true" />
                  </a>

                  <button
                    type="button"
                    onClick={() => {
                      setPendingLaunchAction(null);
                      setLaunchNeedsManualTap(false);
                    }}
                    aria-label="Dismiss quick launch bar"
                    className="min-h-[40px] min-w-[40px] rounded-lg text-[#CBD5E1] hover:text-white flex items-center justify-center shrink-0"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              );
            })()}

            {/* Voice / TTS Feedback Banner */}
            {(voiceError || ttsError || isListening || isTranscribing) && (
              <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#0D1A37] border border-[#D4AF37]/25 text-xs">
                {isListening ? (
                  <div className="flex items-center gap-2.5 text-[#F4DE96]">
                    <span className="flex items-center gap-0.5 h-3.5" aria-hidden="true">
                      <span className="w-0.5 h-full bg-[#E5C158] rounded-full animate-wave-bar" />
                      <span
                        className="w-0.5 h-full bg-[#E5C158] rounded-full animate-wave-bar"
                        style={{ animationDelay: '0.15s' }}
                      />
                      <span
                        className="w-0.5 h-full bg-[#E5C158] rounded-full animate-wave-bar"
                        style={{ animationDelay: '0.3s' }}
                      />
                    </span>
                    <span>
                      Listening in {currentLangOption.nativeLabel} — speak any command
                    </span>
                  </div>
                ) : isTranscribing ? (
                  <div className="flex items-center gap-2 text-[#F4DE96]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span>Transcribing voice in {currentLangOption.nativeLabel}...</span>
                  </div>
                ) : (
                  <span className="text-rose-300" role="alert">
                    {voiceError || ttsError}
                  </span>
                )}

                {(voiceError || ttsError) && (
                  <button
                    type="button"
                    onClick={() => {
                      clearVoiceError();
                      clearTtsError();
                    }}
                    aria-label="Dismiss voice notice"
                    className="p-1 text-[#94A3B8] hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}

            {/* Active Connected Website Bar */}
            {activeSite && (
              <div
                data-testid="active-site-bar"
                role="region"
                aria-label="Active connected website"
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0D1A37] border border-[#D4AF37]/40"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (sitePage?.url === activeSite.url) {
                      setIsBrowserOpen(true);
                    } else {
                      void navigateBrowserUrl(activeSite.url, false);
                    }
                  }}
                  className="flex items-center gap-2 min-w-0 flex-1 text-left min-h-[36px]"
                >
                  <Globe className="w-4 h-4 text-[#E5C158] shrink-0" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#F4DE96] truncate">
                      {activeSite.hostname}
                    </p>
                    <p className="text-[11px] text-[#94A3B8] truncate">
                      {activeSite.title || 'Connected site'}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (sitePage?.url === activeSite.url) {
                        setIsBrowserOpen(true);
                      } else {
                        void navigateBrowserUrl(activeSite.url, false);
                      }
                    }}
                    data-testid="open-live-browser-btn"
                    className="min-h-[34px] px-2.5 rounded-lg bg-[#D4AF37]/20 border border-[#E5C158]/55 text-[11px] font-semibold text-[#F4DE96] hover:bg-[#D4AF37]/30 whitespace-nowrap"
                  >
                    Open Web
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRefreshActiveSite()}
                    disabled={isRefreshingSite}
                    aria-label="Refresh connected website"
                    className="min-h-[34px] min-w-[34px] rounded-lg text-[#CBD5E1] hover:text-[#F4DE96] hover:bg-[#14274E] flex items-center justify-center"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isRefreshingSite ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                  {/^https?:\/\//i.test(activeSite.url) && (
                    <a
                      href={activeSite.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Open connected website in browser"
                      className="min-h-[34px] min-w-[34px] rounded-lg text-[#CBD5E1] hover:text-[#F4DE96] hover:bg-[#14274E] flex items-center justify-center"
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSite(null);
                      setSitePage(null);
                      setIsBrowserOpen(false);
                    }}
                    aria-label="Clear connected website"
                    className="min-h-[34px] min-w-[34px] rounded-lg text-[#94A3B8] hover:text-white hover:bg-[#14274E] flex items-center justify-center"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* Active Google Sheet Chip */}
            {activeSheet && (
              <div
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0B1B36] border border-[#D4AF37]/40"
                data-testid="active-sheet-chip"
              >
                <button
                  type="button"
                  onClick={() => setIsSheetsModalOpen(true)}
                  className="flex items-center gap-2 min-w-0 flex-1 text-left"
                >
                  <FileSpreadsheet className="w-4 h-4 text-[#E5C158] shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#F4DE96] truncate">
                      {activeSheet.title}
                    </p>
                    <p className="text-[11px] text-[#94A3B8] truncate tabular-nums">
                      Tab: {activeSheet.activeTab} · {activeSheet.values.length} rows live
                    </p>
                  </div>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={isLoadingSheet}
                    onClick={() =>
                      void handleOpenSheetById(activeSheet.spreadsheetId, activeSheet.activeTab)
                    }
                    aria-label="Refresh connected Google Sheet"
                    className="min-h-[34px] min-w-[34px] rounded-lg text-[#CBD5E1] hover:text-[#F4DE96] hover:bg-[#14274E] flex items-center justify-center disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isLoadingSheet ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSheet(null)}
                    aria-label="Disconnect Google Sheet"
                    className="min-h-[34px] min-w-[34px] rounded-lg text-[#94A3B8] hover:text-white hover:bg-[#14274E] flex items-center justify-center"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* Active Local Excel / CSV Chip */}
            {activeWorkbook && !activeSheet && (
              <div
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0B1B36] border border-[#D4AF37]/40"
                data-testid="active-excel-chip"
              >
                <button
                  type="button"
                  onClick={() => setIsExcelModalOpen(true)}
                  className="flex items-center gap-2 min-w-0 flex-1 text-left"
                >
                  <FileSpreadsheet className="w-4 h-4 text-[#E5C158] shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#F4DE96] truncate">
                      {activeWorkbook.fileName}
                    </p>
                    <p className="text-[11px] text-[#94A3B8] truncate tabular-nums">
                      Tab: {activeWorkbook.activeTab} ·{' '}
                      {(
                        activeWorkbook.sheets.find((s) => s.name === activeWorkbook.activeTab)
                          ?.rows.length ?? 0
                      )}{' '}
                      rows
                      {activeWorkbook.modifiedCount > 0
                        ? ` · ${activeWorkbook.modifiedCount} unsaved edit${
                            activeWorkbook.modifiedCount === 1 ? '' : 's'
                          }`
                        : ''}
                    </p>
                  </div>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const bytes = exportWorkbookToXlsxBytes(activeWorkbook);
                      triggerWorkbookFileDownload(
                        bytes,
                        `${getDownloadBaseName(activeWorkbook.fileName)}.xlsx`,
                        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                      );
                    }}
                    aria-label="Download updated Excel file"
                    className="min-h-[34px] min-w-[34px] rounded-lg text-[#CBD5E1] hover:text-[#F4DE96] hover:bg-[#14274E] flex items-center justify-center"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={clearActiveWorkbook}
                    aria-label="Close Excel or CSV file"
                    className="min-h-[34px] min-w-[34px] rounded-lg text-[#94A3B8] hover:text-white hover:bg-[#14274E] flex items-center justify-center"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* Compact Language Segmented Switcher + Quick Tools */}
            <div className="flex items-center justify-between gap-1.5">
              <div
                className="inline-flex items-center p-0.5 rounded-xl bg-[#060D1F] border border-[#1E325D]"
                role="group"
                aria-label="Voice input language"
              >
                {VOICE_LANGUAGES.map((lang) => {
                  const selected = activeLanguage === lang.code;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => handleLanguageChange(lang.code)}
                      aria-pressed={selected}
                      className={`min-h-[34px] px-2 sm:px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158] ${
                        selected
                          ? 'bg-[#D4AF37] text-[#060D1F] font-semibold'
                          : 'text-[#94A3B8] hover:text-[#F4DE96]'
                      }`}
                    >
                      {lang.nativeLabel}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsExcelModalOpen(true)}
                  data-testid="open-excel-workspace-btn"
                  aria-label="Open Excel or CSV workspace"
                  className={`min-h-[36px] px-2 sm:px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158] ${
                    activeWorkbook
                      ? 'bg-[#D4AF37]/25 border-[#E5C158] text-[#F4DE96]'
                      : 'bg-[#060D1F] border-[#D4AF37]/35 text-[#F4DE96] hover:bg-[#13254B]'
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#E5C158]" aria-hidden="true" />
                  <span className="hidden sm:inline">{activeWorkbook ? 'Excel On' : 'Excel'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAuthNotice(null);
                    setIsWorkspaceModalOpen(true);
                  }}
                  data-testid="open-workspace-hub-btn"
                  aria-label="Connect Google Workspace (Gmail, Drive, Calendar)"
                  className={`min-h-[36px] px-2 sm:px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158] ${
                    hasWorkspaceToken
                      ? 'bg-[#D4AF37]/25 border-[#E5C158] text-[#F4DE96]'
                      : 'bg-[#060D1F] border-[#D4AF37]/35 text-[#F4DE96] hover:bg-[#13254B]'
                  }`}
                >
                  <Mail className="w-3.5 h-3.5 text-[#E5C158]" aria-hidden="true" />
                  <span className="hidden sm:inline">{hasWorkspaceToken ? 'Google On' : 'Google'}</span>
                </button>

                {isOwner && (
                  <button
                    type="button"
                    onClick={() => setIsSheetsModalOpen(true)}
                    data-testid="open-sheets-workspace-btn"
                    aria-label="Connect Google Sheets"
                    className={`min-h-[36px] px-2 sm:px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158] ${
                      activeSheet
                        ? 'bg-[#D4AF37]/25 border-[#E5C158] text-[#F4DE96]'
                        : 'bg-[#060D1F] border-[#D4AF37]/35 text-[#F4DE96] hover:bg-[#13254B]'
                    }`}
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#E5C158]" aria-hidden="true" />
                    <span className="hidden sm:inline">{activeSheet ? 'Sheet On' : 'Sheets'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsScheduleModalOpen(true)}
                  data-testid="open-scheduled-messages-btn"
                  aria-label="Scheduled messages"
                  className={`min-h-[36px] px-2 sm:px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158] ${
                    scheduledMessages.some((i) => isScheduledMessageDue(i, scheduleClockTs))
                      ? 'bg-[#D4AF37]/25 border-[#E5C158] text-[#F4DE96]'
                      : 'bg-[#060D1F] border-[#D4AF37]/35 text-[#F4DE96] hover:bg-[#13254B]'
                  }`}
                >
                  <CalendarClock className="w-3.5 h-3.5 text-[#E5C158]" aria-hidden="true" />
                  <span className="hidden sm:inline">Schedule</span>
                  {scheduledMessages.filter((i) => i.status === 'pending').length > 0 && (
                    <span className="px-1.5 py-0.5 rounded-md bg-[#D4AF37] text-[#060D1F] text-[10px] font-bold leading-none tabular-nums">
                      {scheduledMessages.filter((i) => i.status === 'pending').length}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setIsSiteModalOpen(true)}
                  data-testid="open-site-workspace-btn"
                  aria-label="Connect a website link"
                  className={`min-h-[36px] px-2 sm:px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158] ${
                    activeSite
                      ? 'bg-[#D4AF37]/20 border-[#E5C158] text-[#F4DE96]'
                      : 'bg-[#060D1F] border-[#D4AF37]/35 text-[#F4DE96] hover:bg-[#13254B]'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5 text-[#E5C158]" aria-hidden="true" />
                  <span className="hidden sm:inline">{activeSite ? 'Site On' : '+ Site'}</span>
                </button>
              </div>
            </div>

            {/* Composer Input Row */}
            <form onSubmit={handleFormSubmit} className="flex items-end gap-2">
              {/* Voice Input Microphone Button (48x48px Primary Thumb Target) */}
              <button
                type="button"
                onClick={toggleListening}
                disabled={isTranscribing}
                aria-label={
                  isListening
                    ? `Stop voice recording (${currentLangOption.label})`
                    : `Start voice input in ${currentLangOption.label}`
                }
                aria-pressed={isListening}
                className={`h-12 w-12 rounded-2xl shrink-0 flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4DE96] ${
                  isListening
                    ? 'bg-rose-500 text-white shadow-[0_0_20px_rgba(244,63,94,0.45)] scale-105'
                    : 'bg-gradient-to-br from-[#D4AF37] to-[#E5C158] text-[#060D1F] shadow-[0_4px_16px_rgba(212,175,55,0.28)] hover:brightness-105 active:scale-95'
                }`}
              >
                {isListening ? (
                  <MicOff className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <Mic className="w-5 h-5 stroke-[2.25]" aria-hidden="true" />
                )}
              </button>

              {/* Text Input */}
              <div className="flex-1 min-w-0 relative">
                <label htmlFor="chat-message-input" className="sr-only">
                  Message input ({currentLangOption.label})
                </label>
                <textarea
                  ref={textareaRef}
                  id="chat-message-input"
                  rows={1}
                  value={displayedInput}
                  onChange={(e) => {
                    setInterimTranscript('');
                    setInputText(e.target.value);
                  }}
                  onKeyDown={handleTextareaKeyDown}
                  placeholder={currentLangOption.placeholder}
                  disabled={isSending}
                  className="w-full min-h-[48px] max-h-32 px-4 py-3 rounded-2xl bg-[#0C1730] border border-[#223564] text-[15px] text-[#F4F6FA] placeholder-[#7B8CA8] resize-none leading-snug focus:outline-none focus:border-[#E5C158] focus:ring-1 focus:ring-[#E5C158] disabled:opacity-60"
                />
              </div>

              {/* Send Button */}
              <button
                type="submit"
                disabled={isSending || !displayedInput.trim()}
                aria-label="Send message"
                className="h-12 w-12 rounded-2xl shrink-0 bg-[#14274E] border border-[#D4AF37]/35 text-[#F4DE96] hover:bg-[#1B3363] hover:border-[#D4AF37]/60 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
              >
                {isSending ? (
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                ) : (
                  <SendHorizontal className="w-5 h-5" aria-hidden="true" />
                )}
              </button>
            </form>
          </div>
        </footer>
      </div>

      {/* Side-by-Side (Desktop) / Full-Screen (Mobile) Live Web Browser */}
      {isBrowserOpen && (
        <LiveWebBrowser
          page={sitePage}
          actionLog={siteActionLog}
          canGoBack={browserHistoryIdx > 0}
          canGoForward={browserHistoryIdx < browserHistory.length - 1}
          isLoading={browserLoading}
          isAgentWorking={isAgentWorking}
          agentStatus={agentStatus}
          agentReply={agentReply}
          formDraft={siteFormDraft}
          error={browserError}
          onNavigate={(url, refresh) => void navigateBrowserUrl(url, refresh)}
          onBack={handleBrowserBack}
          onForward={handleBrowserForward}
          onAskAi={(prompt) => void sendMessage(prompt, undefined, false, false, true)}
          onPasteContent={(pastedText) => {
            if (!sitePage) return;
            const merged = mergeUserPastedSiteData(sitePage, pastedText);
            pushBrowserPage(merged, false);
            setSiteActionLog((prev) => [
              ...prev.slice(-6),
              {
                action: 'read',
                label: `Pasted ${merged.wordCount} words`,
                url: merged.url,
              },
            ]);
          }}
          onClearFormDraft={() => setSiteFormDraft(null)}
          onClose={() => setIsBrowserOpen(false)}
        />
      )}

      {/* Settings Modal */}
      {isSettingsOpen && (
        <SettingsModal
          settings={settings}
          contacts={contacts}
          savedChatsCount={sessions.filter((s) => s.messages.length > 0).length}
          googleUser={
            googleUser
              ? {
                  displayName: googleUser.displayName,
                  email: googleUser.email,
                  photoURL: googleUser.photoURL,
                }
              : null
          }
          isOwner={isOwner}
          isSigningInGoogle={isSigningInGoogle}
          authNotice={authNotice}
          onGoogleSignIn={() => handleGoogleSignIn(false)}
          onGoogleSignOut={() => void handleGoogleSignOut()}
          onSave={handleSaveSettings}
          onClearHistory={handleClearAllHistory}
          onClose={() => setIsSettingsOpen(false)}
        />
      )}

      {/* Website Workspace Modal */}
      {isSiteModalOpen && (
        <SiteWorkspaceModal
          activeSite={activeSite}
          savedSites={savedSites}
          language={activeLanguage}
          onConnectSite={handleConnectSite}
          onSelectSavedSite={(site) =>
            setActiveSite({
              url: site.url,
              hostname: site.hostname,
              title: site.title,
              wordCount: site.wordCount,
            })
          }
          onDeleteSavedSite={handleDeleteSavedSite}
          onClearActiveSite={() => {
            setActiveSite(null);
            setSitePage(null);
            setAgentReply(null);
            setAgentStatus(null);
            setSiteFormDraft(null);
            setIsBrowserOpen(false);
          }}
          onRunQuickPrompt={(prompt) => void sendMessage(prompt)}
          onClose={() => setIsSiteModalOpen(false)}
        />
      )}

      {/* Google Sheets Live Workspace Modal */}
      {isSheetsModalOpen && (
        <SheetsWorkspaceModal
          hasGoogleToken={hasGoogleToken}
          isSigningInGoogle={isSigningInGoogle}
          authNotice={authNotice}
          activeSheet={activeSheet}
          recentSheets={recentSheets}
          isLoadingRecent={isLoadingRecentSheets}
          isLoadingSheet={isLoadingSheet}
          sheetsError={sheetsError}
          sheetsNotice={sheetsNotice}
          onGoogleSignIn={() => handleGoogleSignIn(true)}
          onLoadRecent={handleLoadRecentSheets}
          onBrowseDrivePicker={handleBrowseDrivePicker}
          onOpenSheetById={handleOpenSheetById}
          onCreateSpreadsheet={handleCreateSpreadsheet}
          onSwitchTab={async (tabName) => {
            if (!activeSheet) return;
            await handleOpenSheetById(activeSheet.spreadsheetId, tabName);
          }}
          onRefreshActiveSheet={async () => {
            if (!activeSheet) return;
            await handleOpenSheetById(activeSheet.spreadsheetId, activeSheet.activeTab);
          }}
          onDisconnectSheet={() => {
            setActiveSheet(null);
            setSheetsNotice(null);
          }}
          onExecuteSheetAction={async (act) => {
            const res = await executeSheetMutation(act);
            return res.ok;
          }}
          onClose={() => setIsSheetsModalOpen(false)}
        />
      )}

      {/* Google Workspace Hub Modal (Gmail, Drive, Calendar, Sheets) */}
      {isWorkspaceModalOpen && (
        <WorkspaceHubModal
          hasWorkspaceToken={hasWorkspaceToken}
          userEmail={googleUser?.email}
          isSigningIn={isSigningInGoogle}
          authNotice={authNotice}
          onConnectGoogleWorkspace={() => handleGoogleSignIn('workspace')}
          onDisconnect={() => {
            clearGoogleAccessToken();
            setGoogleTokenVersion((v) => v + 1);
            setActiveSheet(null);
            setRecentSheets([]);
          }}
          onOpenSheetsWorkspace={() => setIsSheetsModalOpen(true)}
          onAskAiWithContext={(prompt) => void sendMessage(prompt)}
          onAuthExpired={(msg) => {
            clearGoogleAccessToken();
            setGoogleTokenVersion((v) => v + 1);
            setAuthNotice(msg);
          }}
          onClose={() => setIsWorkspaceModalOpen(false)}
        />
      )}

      {/* Free Client-Side Excel / CSV Workspace Modal (No Google Login Required) */}
      {isExcelModalOpen && (
        <ExcelWorkspaceModal
          activeWorkbook={activeWorkbook}
          savedWorkbooks={savedWorkbooks}
          onSelectSavedWorkbook={handleOpenSavedWorkbook}
          onDeleteSavedWorkbook={handleDeleteSavedWorkbook}
          onLoadWorkbook={(wb) => {
            setActiveSheet(null);
            persistWorkbook(wb, true);
          }}
          onCreateBlankWorkbook={(fileName) => {
            const wb = createBlankWorkbook(fileName);
            setActiveSheet(null);
            persistWorkbook(wb, true);
          }}
          onSwitchTab={(tabName) => {
            const current = activeWorkbookRef.current;
            if (!current) return;
            persistWorkbook({ ...current, activeTab: tabName }, true);
          }}
          onApplyAction={applyLocalWorkbookMutation}
          onCloseWorkbook={clearActiveWorkbook}
          onRunQuickPrompt={(prompt) => {
            setIsExcelModalOpen(false);
            void sendMessage(prompt);
          }}
          onClose={() => setIsExcelModalOpen(false)}
        />
      )}

      {/* Scheduled Messages Modal */}
      {isScheduleModalOpen && (
        <ScheduledMessagesModal
          items={scheduledMessages}
          contacts={contacts}
          language={activeLanguage}
          cloudStatus={whatsappCloudStatus}
          isSyncingCloud={isSyncingCloud}
          onRefreshCloud={syncWhatsAppCloudJobs}
          onRetryCloudJob={async (item) => {
            if (!item.serverJobId) return;
            try {
              const response = await fetch(
                `/api/whatsapp/jobs/${encodeURIComponent(item.serverJobId)}/retry`,
                { method: 'POST' }
              );
              const data = (await response.json().catch(() => null)) as
                | {
                    job?: {
                      status: 'queued' | 'sending' | 'sent' | 'failed';
                      lastError?: string;
                      sentAt?: number;
                      providerMessageId?: string;
                    };
                    status?: WhatsAppCloudStatus;
                    error?: string;
                  }
                | null;
              if (data?.status) setWhatsappCloudStatus(data.status);
              if (!response.ok || !data?.job) {
                setScheduledMessages((prev) =>
                  prev.map((i) =>
                    i.id === item.id
                      ? { ...i, autoSendStatus: 'failed', autoSendError: data?.error || 'Retry failed.' }
                      : i
                  )
                );
                return;
              }
              const job = data.job;
              setScheduledMessages((prev) =>
                prev.map((i) =>
                  i.id === item.id
                    ? {
                        ...i,
                        autoSendStatus: job.status,
                        autoSendError: job.lastError,
                        status: job.status === 'sent' ? 'sent' : 'pending',
                        sentAt: job.status === 'sent' ? job.sentAt ?? Date.now() : i.sentAt,
                        providerMessageId: job.providerMessageId,
                      }
                    : i
                )
              );
            } catch {
              // Ignore transient network errors
            }
          }}
          onSaveItem={async (item) => {
            if (item.channel === 'whatsapp' && item.deliveryMode === 'cloud_api') {
              try {
                const response = await fetch('/api/whatsapp/jobs', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    clientId: item.id,
                    recipientName: item.recipientName,
                    to: item.recipientAddress,
                    message: item.message,
                    templateName: item.templateName,
                    templateLang: item.templateLang,
                    scheduledFor: item.scheduledFor,
                  }),
                });
                const data = (await response.json().catch(() => null)) as
                  | {
                      job?: {
                        id: string;
                        status: 'queued' | 'sending' | 'sent' | 'failed';
                        lastError?: string;
                        sentAt?: number;
                        providerMessageId?: string;
                      };
                      status?: WhatsAppCloudStatus;
                      error?: string;
                    }
                  | null;
                if (data?.status) setWhatsappCloudStatus(data.status);
                if (!response.ok || !data?.job) {
                  return {
                    ok: false,
                    error: data?.error || 'Could not queue WhatsApp Cloud Auto-Send job.',
                  };
                }
                const savedWithServer: ScheduledMessage = {
                  ...item,
                  serverJobId: data.job.id,
                  autoSendStatus: data.job.status,
                  autoSendError: data.job.lastError,
                  status: data.job.status === 'sent' ? 'sent' : 'pending',
                  sentAt: data.job.status === 'sent' ? data.job.sentAt ?? Date.now() : undefined,
                  providerMessageId: data.job.providerMessageId,
                };
                setScheduledMessages((prev) =>
                  [savedWithServer, ...prev.filter((i) => i.id !== item.id)].sort(
                    (a, b) => a.scheduledFor - b.scheduledFor
                  )
                );
                return { ok: true };
              } catch {
                return { ok: false, error: 'Could not reach server to queue auto-send.' };
              }
            }

            setScheduledMessages((prev) =>
              [item, ...prev.filter((i) => i.id !== item.id)].sort(
                (a, b) => a.scheduledFor - b.scheduledFor
              )
            );
            return { ok: true };
          }}
          onDeleteItem={(id) => {
            const target = scheduledMessages.find((i) => i.id === id);
            if (target?.serverJobId && target.status !== 'sent') {
              void fetch(`/api/whatsapp/jobs/${encodeURIComponent(target.serverJobId)}`, {
                method: 'DELETE',
              }).catch(() => {});
            }
            setScheduledMessages((prev) => prev.filter((i) => i.id !== id));
          }}
          onMarkSent={(id) => {
            setScheduledMessages((prev) =>
              prev.map((i) =>
                i.id === id ? { ...i, status: 'sent', sentAt: Date.now() } : i
              )
            );
          }}
          onSnoozeItem={(id, mins) => {
            const nextTime = Date.now() + mins * 60_000;
            setScheduledMessages((prev) =>
              prev.map((i) =>
                i.id === id
                  ? { ...i, scheduledFor: nextTime, notifiedAt: undefined, status: 'pending' }
                  : i
              )
            );
          }}
          onSendNow={(item) => {
            const action = buildScheduledLaunchAction(item);
            if (item.channel === 'other' && item.message) {
              void navigator.clipboard?.writeText(item.message).catch(() => {});
            }
            if (action.targetUrl) {
              triggerActionLink(
                action.targetUrl,
                Boolean(action.openInNewTab),
                action.androidIntentUrl,
                false
              );
              setPendingLaunchAction(action);
              setLaunchNeedsManualTap(false);
            }
            setScheduledMessages((prev) =>
              prev.map((i) =>
                i.id === item.id ? { ...i, status: 'sent', sentAt: Date.now() } : i
              )
            );
            setIsScheduleModalOpen(false);
          }}
          onClose={() => setIsScheduleModalOpen(false)}
        />
      )}

      {/* Draggable Floating Side AI Orb & Mini Panel */}
      {isSideAiOpen && (
        <FloatingSideAi
          appName={settings.appName}
          language={activeLanguage}
          lastLaunchedApp={lastLaunchedApp}
          lastAssistantReply={lastAssistantReply}
          isListening={isListening}
          isSending={isSending}
          isExpanded={isSideAiExpanded}
          isPipOpen={isPipOpen}
          pipNotice={pipNotice}
          onToggleExpand={() => setIsSideAiExpanded((prev) => !prev)}
          onClose={() => {
            setIsSideAiExpanded(false);
            setIsSideAiOpen(false);
          }}
          onToggleMic={toggleListening}
          onQuickSend={(text) => void sendMessage(text)}
          onOpenPip={() => void openFloatingPip()}
          onClosePip={closeFloatingPip}
          onClearPipNotice={() => setPipNotice(null)}
        />
      )}
    </div>
  );
}
