import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Check,
  ContactRound,
  Copy,
  Download,
  ExternalLink,
  FileUp,
  KeyRound,
  Lock,
  Mic,
  Phone,
  Plus,
  Radio,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  Volume2,
  X,
} from './Icons';
import type { AppSettings, SavedContact, VoiceLanguage } from '../types/chat';
import {
  DEFAULT_APP_NAME,
  VOICE_LANGUAGES,
  validatePinChange,
} from '../utils/storage';
import { normalizePhoneNumber } from '../utils/assistantActions';
import {
  mergeContacts,
  parseVCardContacts,
  pickPhoneContacts,
} from '../utils/wakeWordAndContacts';
import { BrandLogo } from './BrandLogo';
import {
  FESTIVAL_PICKER_OPTIONS,
  FESTIVAL_THEMES,
  detectActiveFestivalId,
  resolveFestivalTheme,
  type FestivalMode,
} from '../utils/festivalTheme';
import {
  APK_RELEASE_DOWNLOAD_URL,
  buildApkSharePageUrl,
  getApkInstallGuide,
} from '../utils/apkDistribution';
import {
  buildOwnerHealthReport,
  clearIncidents,
  loadIncidents,
  summarizeIncidentHealth,
  type AppIncident,
  type ServerHealthSnapshot,
} from '../utils/selfHealing';
import { isAndroidWebView } from '../utils/ownerAccess';

export interface GoogleAccountProfile {
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

interface SettingsModalProps {
  settings: AppSettings;
  contacts: SavedContact[];
  savedChatsCount: number;
  googleUser: GoogleAccountProfile | null;
  isOwner: boolean;
  isSigningInGoogle: boolean;
  authNotice: string | null;
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => void;
  onSave: (updated: AppSettings, updatedContacts: SavedContact[]) => void;
  onClearHistory: () => void;
  onClose: () => void;
}

async function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 256;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(typeof reader.result === 'string' ? reader.result : '');
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/png', 0.9));
      };
      img.onerror = () => reject(new Error('Could not read the selected image file.'));
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.onerror = () => reject(new Error('Failed to load the selected file.'));
    reader.readAsDataURL(file);
  });
}

export function SettingsModal({
  settings,
  contacts,
  savedChatsCount,
  googleUser,
  isOwner,
  isSigningInGoogle,
  authNotice,
  onGoogleSignIn,
  onGoogleSignOut,
  onSave,
  onClearHistory,
  onClose,
}: SettingsModalProps) {
  const [appName, setAppName] = useState(settings.appName);
  const [customLogo, setCustomLogo] = useState<string | null>(settings.customLogo);
  const [language, setLanguage] = useState<VoiceLanguage>(settings.language);
  const [autoSpeak, setAutoSpeak] = useState(settings.autoSpeak);
  const [autoSendVoice, setAutoSendVoice] = useState(settings.autoSendVoice);
  const [wakeWordEnabled, setWakeWordEnabled] = useState(settings.wakeWordEnabled);
  const [ownerPinEnabled, setOwnerPinEnabled] = useState(Boolean(settings.ownerPinEnabled));
  const [festivalMode, setFestivalMode] = useState<FestivalMode>(
    settings.festivalMode ?? 'auto'
  );
  const [nameError, setNameError] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const autoDetectedFestival = FESTIVAL_THEMES[detectActiveFestivalId()];
  const previewFestivalTheme = resolveFestivalTheme(festivalMode);

  // Quick Contacts state
  const [localContacts, setLocalContacts] = useState<SavedContact[]>(contacts);
  const [newContactName, setNewContactName] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [contactError, setContactError] = useState<string | null>(null);
  const [contactSyncMessage, setContactSyncMessage] = useState<string | null>(null);
  const vcfInputRef = useRef<HTMLInputElement | null>(null);

  // PIN change section state
  const [showPinForm, setShowPinForm] = useState(false);
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinSavedMessage, setPinSavedMessage] = useState<string | null>(null);
  const [activePin, setActivePin] = useState(settings.pin);

  // Clear history two-step confirmation
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [copiedApkShare, setCopiedApkShare] = useState(false);
  const [copiedOwnerLink, setCopiedOwnerLink] = useState(false);
  const apkGuide = getApkInstallGuide(language);

  // Owner-only health & auto-recovery report state
  const [incidents, setIncidents] = useState<AppIncident[]>(() =>
    isOwner ? loadIncidents() : []
  );
  const [serverHealth, setServerHealth] = useState<ServerHealthSnapshot | null>(null);
  const [isCheckingHealth, setIsCheckingHealth] = useState(false);
  const [copiedHealthReport, setCopiedHealthReport] = useState(false);

  const handleCheckServerHealth = async () => {
    setIsCheckingHealth(true);
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        version?: string;
        uptimeSec?: number;
        timestamp?: number;
      } | null;
      setServerHealth({
        ok: res.ok && Boolean(data?.ok),
        version: data?.version,
        uptimeSec: data?.uptimeSec,
        timestamp: data?.timestamp,
        checkedAt: Date.now(),
      });
    } catch {
      setServerHealth({ ok: false, checkedAt: Date.now() });
    } finally {
      setIncidents(loadIncidents());
      setIsCheckingHealth(false);
    }
  };

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleLogoUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    setLogoError(null);
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setLogoError('Please choose a valid image file (PNG, JPG, or WebP).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setLogoError('Image must be smaller than 5 MB.');
      return;
    }

    try {
      const dataUrl = await resizeImageToDataUrl(file);
      setCustomLogo(dataUrl);
    } catch {
      setLogoError('Unable to process this image. Please try another file.');
    } finally {
      event.target.value = '';
    }
  };

  const handleAddContact = () => {
    setContactError(null);
    const trimmedName = newContactName.trim();
    const normalizedPhone = normalizePhoneNumber(newContactPhone);

    if (!trimmedName) {
      setContactError('Enter a contact name (e.g., Papa, Mummy, Office).');
      return;
    }
    if (normalizedPhone.replace(/\D/g, '').length < 3) {
      setContactError('Enter a valid phone number.');
      return;
    }

    setLocalContacts((prev) => {
      const existingIdx = prev.findIndex(
        (c) => c.name.trim().toLowerCase() === trimmedName.toLowerCase()
      );
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx] = { ...copy[existingIdx], name: trimmedName, phone: normalizedPhone };
        return copy;
      }
      return [
        ...prev,
        {
          id: `contact_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: trimmedName,
          phone: normalizedPhone,
        },
      ];
    });
    setNewContactName('');
    setNewContactPhone('');
  };

  const handleDeleteContact = (id: string) => {
    setLocalContacts((prev) => prev.filter((c) => c.id !== id));
  };

  const handleSyncPhoneContacts = async () => {
    setContactError(null);
    setContactSyncMessage(null);
    const result = await pickPhoneContacts(true);
    if (!result.supported) {
      setContactError(
        'Direct Phone Contact Picker works on Android Chrome. On iPhone or Desktop, tap "Import .vcf File" to load all your contacts at once.'
      );
      return;
    }
    if (result.cancelled || result.contacts.length === 0) {
      return;
    }
    setLocalContacts((prev) => {
      const { merged, addedCount } = mergeContacts(prev, result.contacts);
      setContactSyncMessage(
        `Synced ${result.contacts.length} phone ${result.contacts.length === 1 ? 'contact' : 'contacts'} (${addedCount} new). Click Save Changes.`
      );
      return merged;
    });
  };

  const handleImportVcfFile = async (event: ChangeEvent<HTMLInputElement>) => {
    setContactError(null);
    setContactSyncMessage(null);
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      const parsed = parseVCardContacts(content);
      if (parsed.length === 0) {
        setContactError('No contacts with phone numbers found in that .vcf file.');
      } else {
        setLocalContacts((prev) => {
          const { merged, addedCount } = mergeContacts(prev, parsed);
          setContactSyncMessage(
            `Imported ${parsed.length} contacts (${addedCount} new). Click Save Changes.`
          );
          return merged;
        });
      }
    } catch {
      setContactError('Could not read the selected contacts file.');
    } finally {
      event.target.value = '';
    }
  };

  const handleUpdatePin = () => {
    setPinError(null);
    setPinSavedMessage(null);
    const check = validatePinChange(
      currentPinInput,
      newPinInput,
      confirmPinInput,
      activePin
    );
    if (!check.valid) {
      setPinError(check.error ?? 'Could not update PIN.');
      return;
    }
    setActivePin(newPinInput);
    setOwnerPinEnabled(true);
    setCurrentPinInput('');
    setNewPinInput('');
    setConfirmPinInput('');
    setShowPinForm(false);
    setPinSavedMessage('PIN updated and enabled. Click Save Changes to apply.');
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = isOwner ? appName.trim() : settings.appName;
    if (isOwner && !trimmed) {
      setNameError('App name cannot be empty.');
      return;
    }

    onSave(
      {
        appName: isOwner ? trimmed.slice(0, 40) : settings.appName,
        customLogo: isOwner ? customLogo : settings.customLogo,
        pin: isOwner ? activePin : settings.pin,
        language,
        autoSpeak,
        autoSendVoice,
        wakeWordEnabled,
        ownerPinEnabled: isOwner ? ownerPinEnabled : settings.ownerPinEnabled,
        skipPinOnLaunch: isOwner
          ? ownerPinEnabled
            ? false
            : true
          : settings.skipPinOnLaunch,
        festivalMode,
      },
      localContacts
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#020611]/80 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="w-full sm:max-w-lg max-h-[90dvh] bg-[#0B152C] border border-[#D4AF37]/28 rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-[#24396B]" aria-hidden="true" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#D4AF37]/14 shrink-0">
          <h2
            id="settings-modal-title"
            className="text-lg font-bold tracking-[0.06em] text-[#F4DE96]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            App Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-h-[44px] min-w-[44px] -mr-2 rounded-xl text-[#94A3B8] hover:text-[#F4F6FA] hover:bg-[#14254B] flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
            {/* Section 0: Google / Owner Account */}
            {googleUser ? (
              <section
                className="p-4 rounded-2xl bg-[#060D1F] border border-[#D4AF37]/30 space-y-3"
                data-testid="settings-google-account"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {googleUser.photoURL ? (
                      <img
                        src={googleUser.photoURL}
                        alt={googleUser.displayName || 'Google Account'}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-full border border-[#D4AF37]/40 object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-[#13254B] border border-[#D4AF37]/40 flex items-center justify-center text-sm font-bold text-[#F4DE96] shrink-0">
                        {(googleUser.displayName || googleUser.email || 'G')[0].toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#F4DE96] truncate">
                        {googleUser.displayName || 'Google Account'}
                      </p>
                      <p className="text-xs text-[#94A3B8] truncate">
                        {googleUser.email || 'Connected with permission'}
                      </p>
                    </div>
                  </div>
                  {isOwner ? (
                    <span
                      data-testid="owner-badge"
                      className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#D4AF37]/20 border border-[#E5C158]/50 text-[10px] font-semibold text-[#F4DE96]"
                    >
                      <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                      Owner
                    </span>
                  ) : (
                    <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-[10px] font-semibold text-emerald-200">
                      <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                      Connected
                    </span>
                  )}
                </div>

                {!isOwner && (
                  <p
                    data-testid="settings-non-owner-notice"
                    className="rounded-xl bg-amber-950/35 border border-amber-400/35 px-3 py-2 text-[11px] text-amber-100 leading-snug"
                  >
                    This Google account does not have Owner access. Tap <strong>Switch / Sign Out</strong> and sign in with your Owner Google account.
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onGoogleSignOut}
                    className="min-h-[38px] px-3 rounded-xl border border-[#24396B] text-xs font-medium text-[#CBD5E1] hover:text-rose-200 hover:border-rose-400/40"
                  >
                    Switch / Sign Out
                  </button>
                </div>
              </section>
            ) : (
              <section
                className="p-4 rounded-2xl bg-[#060D1F] border border-[#D4AF37]/28 space-y-3"
                data-testid="settings-owner-login-card"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[#F4DE96] flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#E5C158] shrink-0" aria-hidden="true" />
                      <span>Owner Account</span>
                    </h3>
                    <p className="text-[11px] text-[#94A3B8] leading-snug mt-1">
                      Sign in with your verified Google account to unlock Branding, Logo, PIN &amp; System Health. Regular users need no login.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isAndroidWebView() ? (
                    <>
                      <a
                        href={`${typeof window !== 'undefined' ? window.location.origin : ''}/?owner=1&open_browser=1`}
                        data-testid="settings-owner-open-chrome-btn"
                        className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-xs font-bold inline-flex items-center gap-1.5 shadow-sm hover:brightness-105 transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Open in Chrome for Owner Sign-In</span>
                      </a>
                      <button
                        type="button"
                        data-testid="settings-owner-copy-link-btn"
                        onClick={() => {
                          const ownerUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/?owner=1`;
                          void navigator.clipboard?.writeText(ownerUrl).then(() => {
                            setCopiedOwnerLink(true);
                            window.setTimeout(() => setCopiedOwnerLink(false), 2200);
                          });
                        }}
                        className="min-h-[42px] px-3 rounded-xl border border-[#24396B] text-xs font-medium text-[#CBD5E1] hover:text-[#F4DE96] hover:border-[#E5C158]/50 inline-flex items-center gap-1.5"
                      >
                        {copiedOwnerLink ? (
                          <Check className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{copiedOwnerLink ? 'Copied!' : 'Copy Chrome Link'}</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={isSigningInGoogle}
                      onClick={() => void onGoogleSignIn()}
                      data-testid="settings-owner-signin-btn"
                      className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-xs font-bold inline-flex items-center gap-1.5 shadow-sm hover:brightness-105 transition disabled:opacity-60"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isSigningInGoogle ? 'Signing in...' : 'Owner Sign-In with Google'}</span>
                    </button>
                  )}
                </div>
                {isSigningInGoogle && !isAndroidWebView() && (
                  <p className="text-[10.5px] text-[#E5C158] leading-snug">
                    Google Sign-In window opened — select your Owner Gmail account there (check browser tabs or allow pop-ups if hidden).
                  </p>
                )}
                {isAndroidWebView() && (
                  <p className="text-[10.5px] text-[#94A3B8] leading-snug">
                    Google blocks sign-in popups inside Android APK WebViews — tap <strong>Open in Chrome</strong> (or <strong>Copy Chrome Link</strong> on older APKs) to sign in securely.
                  </p>
                )}
                {authNotice && (
                  <p
                    role="alert"
                    className="rounded-xl bg-rose-950/40 border border-rose-400/35 px-3 py-2 text-[11px] text-rose-100 leading-snug"
                  >
                    {authNotice}
                  </p>
                )}
              </section>
            )}

            {/* Section 1: App Branding */}
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#F4F6FA]">Branding & Emblem</h3>
                {!isOwner && (
                  <span
                    data-testid="branding-owner-lock"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#13254B] border border-[#24396B] text-[10px] font-medium text-[#CBD5E1]"
                  >
                    <Lock className="w-3 h-3 text-[#E5C158]" aria-hidden="true" />
                    Owner Only
                  </span>
                )}
              </div>

              {!isOwner && (
                <p className="text-[11px] text-[#94A3B8] leading-snug">
                  Managed by <span className="text-[#F4DE96] font-medium">Owner</span>. Sign in at the top to edit branding or PIN.
                </p>
              )}

              <div>
                <label
                  htmlFor="settings-app-name"
                  className="block text-xs font-medium text-[#CBD5E1] mb-1.5"
                >
                  App Name
                </label>
                <input
                  id="settings-app-name"
                  type="text"
                  maxLength={40}
                  disabled={!isOwner}
                  value={appName}
                  onChange={(e) => {
                    setAppName(e.target.value);
                    setNameError(null);
                  }}
                  placeholder={DEFAULT_APP_NAME}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#060D1F] border border-[#24396B] text-sm text-[#F4F6FA] placeholder-[#64748B] focus:outline-none focus:border-[#E5C158] focus:ring-1 focus:ring-[#E5C158] disabled:opacity-55 disabled:cursor-not-allowed"
                />
                {nameError && (
                  <p className="mt-1.5 text-xs text-rose-300" role="alert">
                    {nameError}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-4">
                <BrandLogo
                  key={customLogo ?? 'default-logo'}
                  customLogo={customLogo}
                  appName={appName || DEFAULT_APP_NAME}
                  festivalTheme={previewFestivalTheme}
                  size="lg"
                />
                <div className="flex-1 min-w-0 space-y-2">
                  <p className="text-xs text-[#CBD5E1]">Custom Logo Image</p>
                  <div className="flex items-center gap-2 flex-wrap">
                    <input
                      ref={fileInputRef}
                      id="settings-logo-upload"
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      disabled={!isOwner}
                      onChange={handleLogoUpload}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      disabled={!isOwner}
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#13254B] border border-[#D4AF37]/35 text-xs font-medium text-[#F4DE96] hover:bg-[#19305E] flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158] disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Upload Logo</span>
                    </button>

                    {customLogo && isOwner && (
                      <button
                        type="button"
                        onClick={() => setCustomLogo(null)}
                        className="min-h-[40px] px-3 py-2 rounded-xl border border-[#24396B] text-xs font-medium text-[#CBD5E1] hover:text-[#F4F6FA] hover:border-[#D4AF37]/40 flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Reset Emblem</span>
                      </button>
                    )}
                  </div>
                  {logoError && (
                    <p className="text-xs text-rose-300" role="alert">
                      {logoError}
                    </p>
                  )}
                </div>
              </div>

              {/* Festival Theme & Logo Auto-Sync Picker (Available to all users) */}
              <div className="pt-2 space-y-2 border-t border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="settings-festival-mode"
                    className="text-xs font-semibold text-[#F4F6FA]"
                  >
                    Festival Theme &amp; Logo
                  </label>
                  <span
                    className="text-[10.5px] font-medium px-2 py-0.5 rounded-md border"
                    style={{
                      backgroundColor: previewFestivalTheme.surface,
                      borderColor: previewFestivalTheme.accent,
                      color: previewFestivalTheme.accentLight,
                    }}
                  >
                    {previewFestivalTheme.name}
                  </span>
                </div>
                <select
                  id="settings-festival-mode"
                  data-testid="settings-festival-select"
                  value={festivalMode}
                  onChange={(e) => setFestivalMode(e.target.value as FestivalMode)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#060D1F] border border-[#24396B] text-xs font-medium text-[#F4F6FA] focus:outline-none focus:border-[#E5C158] focus:ring-1 focus:ring-[#E5C158]"
                >
                  <option value="auto">
                    Auto by Festival Date (Now: {autoDetectedFestival.name})
                  </option>
                  {FESTIVAL_PICKER_OPTIONS.map((id) => (
                    <option key={id} value={id}>
                      Preview: {FESTIVAL_THEMES[id].name}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-[#94A3B8] leading-snug">
                  Auto switches theme colors, logo badge, browser favicon, and Android APK icon automatically on Diwali, Navratri, Uttarayan, Holi, Eid, Independence Day, Republic Day, Christmas &amp; New Year.
                </p>
              </div>
            </section>

            <hr className="border-[#D4AF37]/14" />

            {/* Section 2: Voice & Assistant Commands */}
            <section className="space-y-4">
              <h3 className="text-sm font-semibold text-[#F4F6FA]">Voice & Smart Actions</h3>

              <div>
                <span className="block text-xs font-medium text-[#CBD5E1] mb-2">
                  Default Voice Input Language
                </span>
                <div
                  className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#060D1F] border border-[#1E325D]"
                  role="group"
                  aria-label="Default voice language"
                >
                  {VOICE_LANGUAGES.map((lang) => {
                    const selected = language === lang.code;
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => setLanguage(lang.code)}
                        aria-pressed={selected}
                        className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158] ${
                          selected
                            ? 'bg-[#D4AF37] text-[#060D1F] font-semibold'
                            : 'text-[#CBD5E1] hover:text-[#F4DE96]'
                        }`}
                      >
                        {lang.nativeLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#F4F6FA] flex items-center gap-1.5">
                    <Mic className="w-4 h-4 text-[#E5C158]" aria-hidden="true" />
                    <span>Auto-run voice commands</span>
                  </p>
                  <p className="text-xs text-[#94A3B8] mt-0.5">
                    Immediately execute calls, apps, and questions after speaking.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoSendVoice}
                  aria-label="Auto-run voice commands"
                  onClick={() => setAutoSendVoice((prev) => !prev)}
                  className={`relative w-12 h-7 rounded-full transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158] ${
                    autoSendVoice ? 'bg-[#D4AF37]' : 'bg-[#1C2E56]'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-[#060D1F] shadow-sm transition-transform duration-150 ${
                      autoSendVoice ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#F4F6FA] flex items-center gap-1.5">
                    <Radio className="w-4 h-4 text-[#E5C158]" aria-hidden="true" />
                    <span>Hands-Free &ldquo;Mr Solanki&rdquo; Wake Word</span>
                  </p>
                  <p className="text-xs text-[#94A3B8] mt-0.5">
                    Listens continuously while the app is open and auto-resumes when you return. (Android/iOS block web apps from using the mic when fully closed.)
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={wakeWordEnabled}
                  aria-label="Hands-Free Mr Solanki Wake Word"
                  onClick={() => setWakeWordEnabled((prev) => !prev)}
                  className={`relative w-12 h-7 rounded-full transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158] ${
                    wakeWordEnabled ? 'bg-[#D4AF37]' : 'bg-[#1C2E56]'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-[#060D1F] shadow-sm transition-transform duration-150 ${
                      wakeWordEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#F4F6FA] flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4 text-[#E5C158]" aria-hidden="true" />
                    <span>Auto-read AI replies</span>
                  </p>
                  <p className="text-xs text-[#94A3B8] mt-0.5">
                    Voice inputs always reply in voice; turn on to also speak typed replies.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoSpeak}
                  aria-label="Auto-read AI replies"
                  onClick={() => setAutoSpeak((prev) => !prev)}
                  className={`relative w-12 h-7 rounded-full transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158] ${
                    autoSpeak ? 'bg-[#D4AF37]' : 'bg-[#1C2E56]'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-[#060D1F] shadow-sm transition-transform duration-150 ${
                      autoSpeak ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </section>

            <hr className="border-[#D4AF37]/14" />

            {/* Section 3: Phone Contacts for Voice Calling & Messaging */}
            <section className="space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-[#F4F6FA] flex items-center gap-1.5">
                  <Phone className="w-4 h-4 text-[#E5C158]" aria-hidden="true" />
                  <span>Phone Contacts (Voice Call & Message)</span>
                </h3>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  Sync contacts directly from your phone without typing them manually.
                </p>
              </div>

              {/* One-tap Sync from Phone & Import .vcf */}
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => void handleSyncPhoneContacts()}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-xs font-semibold hover:brightness-105 flex items-center gap-1.5 transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4DE96]"
                >
                  <ContactRound className="w-4 h-4" aria-hidden="true" />
                  <span>Sync Phone Contacts</span>
                </button>

                <input
                  ref={vcfInputRef}
                  id="settings-vcf-upload"
                  type="file"
                  accept=".vcf,text/vcard,text/x-vcard"
                  onChange={handleImportVcfFile}
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={() => vcfInputRef.current?.click()}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#13254B] border border-[#D4AF37]/35 text-xs font-medium text-[#F4DE96] hover:bg-[#19305E] flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
                >
                  <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Import .vcf File</span>
                </button>
              </div>

              {contactSyncMessage && (
                <p className="text-xs text-[#F4DE96] flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{contactSyncMessage}</span>
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
                <div>
                  <label htmlFor="quick-contact-name" className="sr-only">
                    Contact Name
                  </label>
                  <input
                    id="quick-contact-name"
                    type="text"
                    value={newContactName}
                    onChange={(e) => {
                      setNewContactName(e.target.value);
                      setContactError(null);
                    }}
                    placeholder="Name (e.g. Papa)"
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#060D1F] border border-[#24396B] text-sm text-[#F4F6FA] placeholder-[#64748B] focus:outline-none focus:border-[#E5C158]"
                  />
                </div>
                <div>
                  <label htmlFor="quick-contact-phone" className="sr-only">
                    Contact Phone Number
                  </label>
                  <input
                    id="quick-contact-phone"
                    type="tel"
                    inputMode="tel"
                    value={newContactPhone}
                    onChange={(e) => {
                      setNewContactPhone(e.target.value);
                      setContactError(null);
                    }}
                    placeholder="Phone number"
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#060D1F] border border-[#24396B] text-sm text-[#F4F6FA] placeholder-[#64748B] tabular-nums focus:outline-none focus:border-[#E5C158]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddContact}
                  className="min-h-[42px] px-3.5 rounded-xl bg-[#13254B] border border-[#D4AF37]/35 text-xs font-semibold text-[#F4DE96] hover:bg-[#19305E] flex items-center justify-center gap-1 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add</span>
                </button>
              </div>

              {contactError && (
                <p className="text-xs text-rose-300" role="alert">
                  {contactError}
                </p>
              )}

              {localContacts.length > 0 && (
                <ul className="divide-y divide-[#1E325D]/70 border border-[#1E325D] rounded-xl bg-[#060D1F]/70 overflow-hidden">
                  {localContacts.map((contact) => (
                    <li
                      key={contact.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-[#F4F6FA]">{contact.name}</span>
                        <span className="mx-2 text-[#475569]" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-[#CBD5E1] tabular-nums">{contact.phone}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteContact(contact.id)}
                        aria-label={`Remove contact ${contact.name}`}
                        className="min-h-[34px] min-w-[34px] rounded-lg text-[#94A3B8] hover:text-rose-300 hover:bg-rose-500/10 flex items-center justify-center transition-colors shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <hr className="border-[#D4AF37]/14" />

            {/* Section 4: PIN Lock Security */}
            <section className="space-y-3" data-testid="settings-pin-section">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-[#F4F6FA] flex items-center gap-1.5">
                    <span>4-Digit PIN Lock (Owner Only)</span>
                    {!isOwner && <Lock className="w-3.5 h-3.5 text-[#E5C158]" aria-hidden="true" />}
                  </h3>
                  <p className="text-xs text-[#94A3B8] mt-0.5">
                    {isOwner
                      ? ownerPinEnabled
                        ? 'PIN lock is ON — users will enter your PIN when opening the app.'
                        : 'PIN lock is OFF — app and APK open directly without asking for a PIN.'
                      : ownerPinEnabled
                        ? 'Owner has enabled the unlock PIN.'
                        : 'PIN lock is OFF. Only the Owner can enable a launch PIN.'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  disabled={!isOwner}
                  data-testid="toggle-owner-pin-btn"
                  aria-checked={ownerPinEnabled}
                  aria-label="Require 4-digit PIN on launch"
                  onClick={() => {
                    if (!isOwner) return;
                    setOwnerPinEnabled((prev) => !prev);
                  }}
                  className={`relative w-12 h-7 rounded-full transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158] disabled:opacity-45 disabled:cursor-not-allowed ${
                    ownerPinEnabled ? 'bg-[#D4AF37]' : 'bg-[#1C2E56]'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-[#060D1F] shadow-sm transition-transform duration-150 ${
                      ownerPinEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {isOwner && (
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-[#CBD5E1]">
                    {ownerPinEnabled ? 'Change your 4-digit unlock PIN' : 'Set a custom 4-digit PIN (turns lock ON)'}
                  </p>
                  <button
                    type="button"
                    data-testid="change-pin-btn"
                    onClick={() => {
                      setShowPinForm((prev) => !prev);
                      setPinError(null);
                    }}
                    aria-expanded={showPinForm}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#24396B] text-xs font-medium text-[#F4DE96] hover:border-[#D4AF37]/50 flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
                  >
                    <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{showPinForm ? 'Hide' : ownerPinEnabled ? 'Change PIN' : 'Set PIN'}</span>
                  </button>
                </div>
              )}

              {pinSavedMessage && (
                <p className="text-xs text-[#F4DE96] flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{pinSavedMessage}</span>
                </p>
              )}

              {showPinForm && isOwner && (
                <div className="pt-2 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label
                        htmlFor="pin-current"
                        className="block text-xs text-[#CBD5E1] mb-1"
                      >
                        Current PIN
                      </label>
                      <input
                        id="pin-current"
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={currentPinInput}
                        onChange={(e) =>
                          setCurrentPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                        }
                        placeholder="••••"
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#060D1F] border border-[#24396B] text-sm text-[#F4F6FA] tracking-[0.25em] tabular-nums focus:outline-none focus:border-[#E5C158]"
                      />
                    </div>
                    <div>
                      <label htmlFor="pin-new" className="block text-xs text-[#CBD5E1] mb-1">
                        New PIN
                      </label>
                      <input
                        id="pin-new"
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={newPinInput}
                        onChange={(e) =>
                          setNewPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                        }
                        placeholder="••••"
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#060D1F] border border-[#24396B] text-sm text-[#F4F6FA] tracking-[0.25em] tabular-nums focus:outline-none focus:border-[#E5C158]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="pin-confirm"
                        className="block text-xs text-[#CBD5E1] mb-1"
                      >
                        Confirm PIN
                      </label>
                      <input
                        id="pin-confirm"
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={confirmPinInput}
                        onChange={(e) =>
                          setConfirmPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                        }
                        placeholder="••••"
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#060D1F] border border-[#24396B] text-sm text-[#F4F6FA] tracking-[0.25em] tabular-nums focus:outline-none focus:border-[#E5C158]"
                      />
                    </div>
                  </div>

                  {pinError && (
                    <p className="text-xs text-rose-300" role="alert">
                      {pinError}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={handleUpdatePin}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#14274E] border border-[#D4AF37]/40 text-xs font-semibold text-[#F4DE96] hover:bg-[#1B3363] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
                  >
                    Apply New PIN
                  </button>
                </div>
              )}
            </section>

            <hr className="border-[#D4AF37]/14" />

            {/* Section 5: Share & Download Android APK */}
            <section className="space-y-3" data-testid="settings-apk-section">
              <div>
                <h3 className="text-sm font-semibold text-[#F4F6FA] flex items-center gap-1.5">
                  <Download className="w-4 h-4 text-[#E5C158]" aria-hidden="true" />
                  <span>{apkGuide.headline}</span>
                </h3>
                <p className="text-xs text-[#94A3B8] mt-0.5 leading-snug">
                  {apkGuide.subline}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={APK_RELEASE_DOWNLOAD_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-3.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-105 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{apkGuide.downloadBtn}</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => {
                    const url =
                      typeof window !== 'undefined'
                        ? buildApkSharePageUrl(window.location.origin)
                        : '/?apk=1';
                    void navigator.clipboard
                      ?.writeText(url)
                      .then(() => {
                        setCopiedApkShare(true);
                        window.setTimeout(() => setCopiedApkShare(false), 2000);
                      })
                      .catch(() => {});
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl border border-[#24396B] bg-[#060D1F] text-xs font-semibold text-[#F4DE96] hover:bg-[#101E3D] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  {copiedApkShare ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                      <span>{apkGuide.copiedLabel}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#E5C158]" aria-hidden="true" />
                      <span>{apkGuide.copyGuideLinkBtn}</span>
                    </>
                  )}
                </button>
              </div>
              <p className="text-[11px] text-[#94A3B8] leading-snug">
                {apkGuide.securityNote}
              </p>
            </section>

            <hr className="border-[#D4AF37]/14" />

            {/* Owner-Only Auto-Recovery, Third-Party Shield & Updates Report */}
            {isOwner && (() => {
              const healthSummary = summarizeIncidentHealth(incidents);
              return (
                <>
                  <section className="space-y-3" data-testid="owner-health-section">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-[#F4F6FA] flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-[#E5C158]" aria-hidden="true" />
                          <span>Owner Health &amp; Auto-Recovery</span>
                        </h3>
                        <p className="text-[11px] text-[#94A3B8] mt-0.5">
                          Auto crash recovery, third-party script error shield &amp; silent PWA updates are active.
                        </p>
                      </div>
                      <span className="shrink-0 px-2 py-0.5 rounded-md bg-[#D4AF37]/20 border border-[#E5C158]/40 text-[10px] font-semibold text-[#F4DE96]">
                        Owner Only
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-xl bg-[#060D1F] border border-[#1E325D] p-2.5">
                        <p className="text-base font-bold text-[#F4F6FA] tabular-nums">
                          {healthSummary.totalRealErrors}
                        </p>
                        <p className="text-[10px] text-[#94A3B8]">Open Errors</p>
                      </div>
                      <div className="rounded-xl bg-[#060D1F] border border-[#1E325D] p-2.5">
                        <p className="text-base font-bold text-emerald-300 tabular-nums">
                          {healthSummary.autoRecoveredCount}
                        </p>
                        <p className="text-[10px] text-[#94A3B8]">Auto-Healed</p>
                      </div>
                      <div className="rounded-xl bg-[#060D1F] border border-[#1E325D] p-2.5">
                        <p className="text-base font-bold text-[#F4DE96] tabular-nums">
                          {healthSummary.thirdPartyBlockedCount}
                        </p>
                        <p className="text-[10px] text-[#94A3B8]">3rd-Party Shield</p>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#060D1F] border border-[#1E325D] p-3 space-y-1.5 text-[11px] text-[#CBD5E1]">
                      {serverHealth && (
                        <p className="font-semibold text-[#F4DE96]">
                          Server: {serverHealth.ok ? 'Online' : 'Offline'}
                          {serverHealth.version ? ` · v${serverHealth.version}` : ''}
                        </p>
                      )}
                      {healthSummary.recommendations.map((rec, i) => (
                        <p key={i} className="leading-snug">
                          • {rec}
                        </p>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isCheckingHealth}
                        onClick={() => void handleCheckServerHealth()}
                        className="min-h-[38px] px-3 rounded-xl bg-[#13254B] border border-[#D4AF37]/35 text-xs font-semibold text-[#F4DE96] hover:bg-[#19305E] whitespace-nowrap disabled:opacity-55"
                      >
                        {isCheckingHealth ? 'Checking...' : 'Check Health'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const report = buildOwnerHealthReport(
                            appName || DEFAULT_APP_NAME,
                            incidents,
                            serverHealth
                          );
                          void navigator.clipboard
                            ?.writeText(report)
                            .then(() => {
                              setCopiedHealthReport(true);
                              window.setTimeout(() => setCopiedHealthReport(false), 2000);
                            })
                            .catch(() => {});
                        }}
                        className="min-h-[38px] px-3 rounded-xl border border-[#24396B] bg-[#060D1F] text-xs font-medium text-[#CBD5E1] hover:text-[#F4DE96] inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        {copiedHealthReport ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                            <span>Report Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-[#E5C158]" aria-hidden="true" />
                            <span>Copy Report</span>
                          </>
                        )}
                      </button>
                      {incidents.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            clearIncidents();
                            setIncidents([]);
                          }}
                          className="min-h-[38px] px-3 rounded-xl border border-[#24396B] text-xs text-[#94A3B8] hover:text-rose-200 hover:border-rose-400/40 whitespace-nowrap"
                        >
                          Clear Log
                        </button>
                      )}
                    </div>
                  </section>

                  <hr className="border-[#D4AF37]/14" />
                </>
              );
            })()}

            {/* Section 6: Local Storage Management */}
            <section className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-[#F4F6FA]">Local Chat History</h3>
                <p className="text-xs text-[#94A3B8] mt-0.5 tabular-nums">
                  {savedChatsCount} {savedChatsCount === 1 ? 'conversation' : 'conversations'} saved on this device
                </p>
              </div>

              {!confirmingClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmingClear(true)}
                  disabled={savedChatsCount === 0}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-rose-400/35 text-xs font-medium text-rose-300 hover:bg-rose-500/15 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Clear History</span>
                </button>
              ) : (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onClearHistory();
                      setConfirmingClear(false);
                    }}
                    className="min-h-[40px] px-3 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
                  >
                    Confirm Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingClear(false)}
                    className="min-h-[40px] px-3 py-2 rounded-xl border border-[#24396B] text-xs text-[#CBD5E1] hover:text-white whitespace-nowrap"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </section>
          </div>

          {/* Sticky Footer Actions */}
          <div className="px-5 py-4 border-t border-[#D4AF37]/14 bg-[#091226] flex items-center justify-between gap-3 shrink-0 flex-wrap">
            <div className="flex items-center gap-3 text-[11px] text-[#94A3B8]">
              <a
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#F4DE96] underline-offset-2 hover:underline whitespace-nowrap"
              >
                Privacy Policy
              </a>
              <span aria-hidden="true">·</span>
              <a
                href="/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#F4DE96] underline-offset-2 hover:underline whitespace-nowrap"
              >
                Terms
              </a>
            </div>
            <div className="flex items-center gap-3 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#24396B] text-sm font-medium text-[#CBD5E1] hover:text-[#F4F6FA] hover:border-[#D4AF37]/40 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-sm font-semibold hover:brightness-105 active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4DE96]"
              >
                Save Changes
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
