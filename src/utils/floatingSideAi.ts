import type { VoiceLanguage } from '../types/chat.ts';

export type SidePlatform = 'android' | 'ios' | 'desktop';

export interface SideAiGuide {
  title: string;
  subtitle: string;
  steps: string[];
  limitationNote: string;
}

export interface SideAiLabels {
  orbLabel: string;
  floatBtn: string;
  popOutBtn: string;
  popOutActive: string;
  splitGuideBtn: string;
  openLastApp: string;
  askPlaceholder: string;
  micLabel: string;
  listening: string;
  sendLabel: string;
  hideLabel: string;
  emptyReply: string;
}

export function clampSideOrbPosition(yPercent: number): number {
  if (!Number.isFinite(yPercent)) return 62;
  return Math.min(80, Math.max(16, Math.round(yPercent)));
}

export function detectSplitScreenPlatform(userAgent = ''): SidePlatform {
  const ua = userAgent.toLowerCase();
  if (/android/.test(ua)) return 'android';
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  return 'desktop';
}

export function supportsDocumentPip(win?: {
  documentPictureInPicture?: { requestWindow?: unknown };
}): boolean {
  const target =
    win ?? (typeof window !== 'undefined' ? (window as unknown as { documentPictureInPicture?: { requestWindow?: unknown } }) : undefined);
  return typeof target?.documentPictureInPicture?.requestWindow === 'function';
}

export function getSideActionLabels(language: VoiceLanguage): SideAiLabels {
  if (language === 'gu-IN') {
    return {
      orbLabel: 'સાઇડ AI ખોલો',
      floatBtn: 'Side AI',
      popOutBtn: 'Floating Window',
      popOutActive: 'Floating ચાલુ',
      splitGuideBtn: 'Split Screen રીત',
      openLastApp: 'ફરી ખોલો',
      askPlaceholder: 'કંઈ પણ લખો અથવા બોલો...',
      micLabel: 'બોલો',
      listening: 'સાંભળી રહ્યો છું...',
      sendLabel: 'મોકલો',
      hideLabel: 'છુપાવો',
      emptyReply: 'કંઈ પણ પૂછો અથવા એપ ખોલવાનું કહો.',
    };
  }
  if (language === 'hi-IN') {
    return {
      orbLabel: 'साइड AI खोलें',
      floatBtn: 'Side AI',
      popOutBtn: 'Floating Window',
      popOutActive: 'Floating चालू',
      splitGuideBtn: 'Split Screen तरीका',
      openLastApp: 'फिर खोलें',
      askPlaceholder: 'कुछ भी लिखें या बोलें...',
      micLabel: 'बोलें',
      listening: 'सुन रहा हूँ...',
      sendLabel: 'भेजें',
      hideLabel: 'छुपाएँ',
      emptyReply: 'कुछ भी पूछें या ऐप खोलने को कहें।',
    };
  }
  return {
    orbLabel: 'Open Side AI',
    floatBtn: 'Side AI',
    popOutBtn: 'Floating Window',
    popOutActive: 'Floating Active',
    splitGuideBtn: 'Split Screen Guide',
    openLastApp: 'Open Again',
    askPlaceholder: 'Type or tap mic...',
    micLabel: 'Speak',
    listening: 'Listening...',
    sendLabel: 'Send',
    hideLabel: 'Hide',
    emptyReply: 'Ask anything or open any app hands-free.',
  };
}

export function buildSideAiGuide(
  platform: SidePlatform,
  language: VoiceLanguage,
  appLabel = 'YouTube'
): SideAiGuide {
  const safeApp = appLabel.trim() || 'App';

  if (language === 'gu-IN') {
    if (platform === 'android') {
      return {
        title: 'Android પર બંને એકસાથે ચાલુ રાખો',
        subtitle: `MR SOLANKI AI + ${safeApp} બાજુ-બાજુ (Split Screen)`,
        steps: [
          'ફોનનું Recents (બધી એપ્સ) બટન દબાવો.',
          'MR SOLANKI AI ના ઉપરના આઇકન પર ટચ કરીને "Split screen" પસંદ કરો.',
          `નીચે ${safeApp} (અથવા કોઈપણ એપ) ખોલો — AI ઉપર/સાઇડમાં ચાલુ રહેશે.`,
        ],
        limitationNote:
          'નોંધ: બ્રાઉઝર/PWA સિક્યોરિટીના લીધે બીજી એપની ઉપર ફ્લોટિંગ બબલ સીધું ન બતાવી શકાય; તેના માટે Android Split Screen અથવા Native Android APK (Display over other apps) જરૂરી છે.',
      };
    }
    if (platform === 'ios') {
      return {
        title: 'iPhone / iPad પર સાઇડમાં રાખો',
        subtitle: `MR SOLANKI AI + ${safeApp}`,
        steps: [
          'iPad હોય તો ઉપરના ••• મેનુમાંથી "Split View" અથવા "Slide Over" પસંદ કરો.',
          `iPhone પર ${safeApp} વાપરતી વખતે ઉપર સ્વાઇપ કરીને તરત AI પર પાછા આવી શકાય.`,
        ],
        limitationNote:
          'નોંધ: iOS બ્રાઉઝર એપને બીજી એપ ઉપર ફ્લોટિંગ બબલ તરીકે રાખવાની પરવાનગી આપતું નથી.',
      };
    }
    return {
      title: 'કમ્પ્યુટર પર હંમેશા ઉપર (Floating Window)',
      subtitle: `MR SOLANKI AI + ${safeApp}`,
      steps: [
        '"Floating Window" બટન પર ક્લિક કરો — નાની AI વિન્ડો સ્ક્રીનની ઉપર ખુલશે.',
        'તેને કોઈપણ ખૂણામાં મૂકીને YouTube અથવા બીજી એપ વાપરો.',
      ],
      limitationNote:
        'જો બ્રાઉઝરમાં Floating Window ન ચાલે, તો બે બ્રાઉઝર વિન્ડો બાજુ-બાજુ ગોઠવી શકો.',
    };
  }

  if (language === 'hi-IN') {
    if (platform === 'android') {
      return {
        title: 'Android पर दोनों एक साथ चालू रखें',
        subtitle: `MR SOLANKI AI + ${safeApp} (Split Screen)`,
        steps: [
          'फोन का Recents बटन दबाएं।',
          'MR SOLANKI AI के ऊपर आइकन पर टैप करके "Split screen" चुनें।',
          `नीचे ${safeApp} खोलें — AI ऊपर/साइड में खुला रहेगा।`,
        ],
        limitationNote:
          'नोट: वेब/PWA सुरक्षा के कारण दूसरी ऐप के ऊपर सीधा फ्लोटिंग बबल केवल Native Android APK ("Display over other apps") में ही संभव है; ब्राउज़र में Split Screen सबसे सही तरीका है।',
      };
    }
    if (platform === 'ios') {
      return {
        title: 'iPhone / iPad पर साइड में रखें',
        subtitle: `MR SOLANKI AI + ${safeApp}`,
        steps: [
          'iPad पर ऊपर ••• मेनू से "Split View" या "Slide Over" चुनें।',
          `iPhone पर ${safeApp} से स्वाइप करके तुरंत AI पर लौट सकते हैं।`,
        ],
        limitationNote:
          'नोट: iOS ब्राउज़र ऐप को दूसरी ऐप के ऊपर फ्लोटिंग बबल दिखाने की अनुमति नहीं देता।',
      };
    }
    return {
      title: 'डेस्कटॉप पर हमेशा ऊपर (Floating Window)',
      subtitle: `MR SOLANKI AI + ${safeApp}`,
      steps: [
        '"Floating Window" पर क्लिक करें — मिनी AI विंडो हमेशा सबसे ऊपर रहेगी।',
        `उसे किनारे रखकर आराम से ${safeApp} या कोई भी टैब चलाएं।`,
      ],
      limitationNote:
        'अगर ब्राउज़र सपोर्ट न करे, तो दोनों विंडो को अगल-बगल रखकर उपयोग करें।',
    };
  }

  if (platform === 'android') {
    return {
      title: 'Keep Both Open on Android',
      subtitle: `MR SOLANKI AI + ${safeApp} (Split Screen)`,
      steps: [
        'Tap your phone’s Recents button.',
        'Tap the MR SOLANKI AI icon at the top and choose "Split screen".',
        `Open ${safeApp} in the bottom half — the AI stays open on the side/top.`,
      ],
      limitationNote:
        'Browser/PWA security blocks floating overlays on top of other native apps. Split Screen works right now; a true system-wide floating bubble requires a native Android APK with "Display over other apps" permission.',
    };
  }

  if (platform === 'ios') {
    return {
      title: 'Keep AI Ready on iOS',
      subtitle: `MR SOLANKI AI + ${safeApp}`,
      steps: [
        'On iPad, tap the ••• menu at the top and pick "Split View" or "Slide Over".',
        `On iPhone, swipe along the bottom bar to switch instantly between ${safeApp} and AI.`,
      ],
      limitationNote:
        'iOS does not allow web apps to draw floating bubbles over other native apps.',
    };
  }

  return {
    title: 'Always-On-Top Floating Window',
    subtitle: `MR SOLANKI AI + ${safeApp}`,
    steps: [
      'Click "Floating Window" to pop out a compact always-on-top mini AI window.',
      `Move it to any corner and keep talking while using ${safeApp} or other apps.`,
    ],
    limitationNote:
      'If your browser does not support Document Picture-in-Picture, snap both windows side-by-side.',
  };
}

export function buildPipWindowCss(): string {
  return `
    :root { color-scheme: dark; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: #060D1F;
      color: #F8FAFC;
      height: 100vh;
      display: flex;
      flex-direction: column;
      border: 1px solid rgba(212, 175, 55, 0.35);
      overflow: hidden;
    }
    .hdr {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 10px 12px;
      background: #0B152C;
      border-bottom: 1px solid rgba(212, 175, 55, 0.25);
    }
    .brand {
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.04em;
      color: #F4DE96;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .badge {
      font-size: 10px;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 6px;
      background: rgba(212, 175, 55, 0.16);
      color: #E5C158;
      border: 1px solid rgba(212, 175, 55, 0.3);
    }
    .body {
      flex: 1;
      padding: 10px 12px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .reply {
      font-size: 12.5px;
      line-height: 1.45;
      color: #E2E8F0;
      background: #0D1A37;
      border: 1px solid #1E325D;
      border-radius: 10px;
      padding: 9px 10px;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .last-app {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 7px 9px;
      border-radius: 10px;
      background: #13254B;
      border: 1px solid rgba(229, 193, 88, 0.35);
      font-size: 11px;
      color: #F4DE96;
    }
    .last-app a {
      color: #060D1F;
      background: linear-gradient(90deg, #D4AF37, #E5C158);
      text-decoration: none;
      font-weight: 700;
      font-size: 11px;
      padding: 4px 9px;
      border-radius: 7px;
      white-space: nowrap;
    }
    .ftr {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 8px 10px;
      background: #0B152C;
      border-top: 1px solid rgba(212, 175, 55, 0.2);
    }
    .mic {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      border: none;
      cursor: pointer;
      font-size: 15px;
      background: linear-gradient(135deg, #D4AF37, #E5C158);
      color: #060D1F;
      font-weight: 700;
      flex-shrink: 0;
    }
    .mic.active {
      background: #E11D48;
      color: #FFFFFF;
    }
    input {
      flex: 1;
      min-width: 0;
      height: 36px;
      border-radius: 9px;
      border: 1px solid #24396B;
      background: #060D1F;
      color: #F8FAFC;
      padding: 0 10px;
      font-size: 12px;
      outline: none;
    }
    input:focus {
      border-color: #E5C158;
    }
    .send {
      height: 36px;
      padding: 0 11px;
      border-radius: 9px;
      border: 1px solid rgba(212, 175, 55, 0.4);
      background: #14274E;
      color: #F4DE96;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
      flex-shrink: 0;
    }
    .send:hover { background: #1B3363; }
  `;
}
