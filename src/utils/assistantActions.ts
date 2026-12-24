import type {
  AssistantAction,
  SavedContact,
  VoiceLanguage,
} from '../types/chat.ts';

export interface AppDirectoryEntry {
  key: string;
  name: string;
  url: string;
  androidPackage?: string;
  androidScheme?: string;
  androidHost?: string;
  aliases: readonly string[];
}

export const APP_DIRECTORY: readonly AppDirectoryEntry[] = [
  {
    key: 'youtube',
    name: 'YouTube',
    url: 'https://www.youtube.com',
    androidPackage: 'com.google.android.youtube',
    aliases: [
      'youtube',
      'you tube',
      'yutube',
      'utube',
      'yt',
      'યુટ્યુબ',
      'યૂટ્યૂબ',
      'યુટ્યૂબ',
      'યુટુબ',
      'યૂટુબ',
      'યુ ટ્યુબ',
      'યૂ ટ્યૂબ',
      'यूट्यूब',
      'यूटूब',
      'युट्युब',
      'युटुब',
      'यू ट्यूब',
    ],
  },
  {
    key: 'whatsapp',
    name: 'WhatsApp',
    url: 'https://wa.me/',
    androidPackage: 'com.whatsapp',
    androidScheme: 'whatsapp',
    androidHost: 'send',
    aliases: [
      'whatsapp',
      'whats app',
      "what's app",
      'watsapp',
      'whatsap',
      'watsap',
      'whatsup',
      'wp',
      'વોટ્સએપ',
      'વ્હોટ્સએપ',
      'વૉટ્સઍપ',
      'વૉટ્સએપ',
      'વોટ્સઅપ',
      'વોટસએપ',
      'વોટ્સ એપ',
      'વ્હોટ્સ એપ',
      'व्हाट्सएप',
      'व्हाट्सऐप',
      'वॉट्सऐप',
      'वॉट्सएप',
      'व्हाट्स ऐप',
    ],
  },
  {
    key: 'instagram',
    name: 'Instagram',
    url: 'https://www.instagram.com',
    androidPackage: 'com.instagram.android',
    aliases: [
      'instagram',
      'instgram',
      'istagram',
      'insta',
      'ig',
      'ઇન્સ્ટાગ્રામ',
      'ઈન્સ્ટાગ્રામ',
      'ઇંસ્ટાગ્રામ',
      'ઈંસ્ટાગ્રામ',
      'ઇન્સ્ટા ગ્રામ',
      'ઇન્સ્ટા',
      'ઈન્સ્ટા',
      'इंस्टाग्राम',
      'इंस्टा ग्राम',
      'इंस्टा',
    ],
  },
  {
    key: 'facebook',
    name: 'Facebook',
    url: 'https://www.facebook.com',
    androidPackage: 'com.facebook.katana',
    aliases: [
      'facebook',
      'face book',
      'facbook',
      'fb',
      'ફેસબુક',
      'ફેસબૂક',
      'ફેસ બુક',
      'फेसबुक',
      'फेसबूक',
      'फेस बुक',
    ],
  },
  {
    key: 'google',
    name: 'Google',
    url: 'https://www.google.com',
    androidPackage: 'com.android.chrome',
    aliases: [
      'google',
      'chrome',
      'google chrome',
      'browser',
      'ગૂગલ',
      'ગુગલ',
      'ગુગલ ક્રોમ',
      'ગૂગલ ક્રોમ',
      'ક્રોમ',
      'ગૂગલ બ્રાઉઝર',
      'गूगल',
      'गुगल',
      'क्रोम',
      'गूगल क्रोम',
    ],
  },
  {
    key: 'maps',
    name: 'Google Maps',
    url: 'https://www.google.com/maps',
    androidPackage: 'com.google.android.apps.maps',
    aliases: [
      'google maps',
      'google map',
      'maps',
      'map',
      'મેપ્સ',
      'મેપ',
      'ગૂગલ મેપ્સ',
      'ગુગલ મેપ્સ',
      'ગુગલ મેપ',
      'मैप्स',
      'मैप',
      'गूगल मैप्स',
      'गूगल मैप',
    ],
  },
  {
    key: 'gmail',
    name: 'Gmail',
    url: 'https://mail.google.com',
    androidPackage: 'com.google.android.gm',
    aliases: ['gmail', 'g mail', 'mail', 'email', 'જીમેલ', 'જીમેઈલ', 'ઈમેલ', 'ઇમેલ', 'जीमेल', 'ईमेल'],
  },
  {
    key: 'spotify',
    name: 'Spotify',
    url: 'https://open.spotify.com',
    androidPackage: 'com.spotify.music',
    androidScheme: 'spotify',
    androidHost: 'open',
    aliases: ['spotify', 'સ્પોટિફાય', 'સ્પોટીફાય', 'स्पॉटिफाई'],
  },
  {
    key: 'telegram',
    name: 'Telegram',
    url: 'https://web.telegram.org',
    androidPackage: 'org.telegram.messenger',
    androidScheme: 'tg',
    androidHost: 'resolve',
    aliases: ['telegram', 'ટેલિગ્રામ', 'ટેલીગ્રામ', 'टेलीग्राम'],
  },
  {
    key: 'twitter',
    name: 'X (Twitter)',
    url: 'https://x.com',
    androidPackage: 'com.twitter.android',
    aliases: ['twitter', 'x app', 'ટ્વિટર', 'ટ્વીટર', 'ट्विटर'],
  },
  {
    key: 'snapchat',
    name: 'Snapchat',
    url: 'https://www.snapchat.com',
    androidPackage: 'com.snapchat.android',
    androidScheme: 'snapchat',
    androidHost: 'open',
    aliases: ['snapchat', 'snap chat', 'snap', 'સ્નેપચેટ', 'સ્નેપ ચેટ', 'स्नैपचैट'],
  },
  {
    key: 'linkedin',
    name: 'LinkedIn',
    url: 'https://www.linkedin.com',
    androidPackage: 'com.linkedin.android',
    aliases: ['linkedin', 'linked in', 'લિંક્ડઇન', 'લિંકડીન', 'लिंक्डइन'],
  },
  {
    key: 'amazon',
    name: 'Amazon',
    url: 'https://www.amazon.in',
    androidPackage: 'in.amazon.mShop.android.shopping',
    aliases: ['amazon', 'એમેઝોન', 'અમેઝોન', 'अमेज़न', 'अमेजन'],
  },
  {
    key: 'flipkart',
    name: 'Flipkart',
    url: 'https://www.flipkart.com',
    androidPackage: 'com.flipkart.android',
    aliases: ['flipkart', 'flip kart', 'ફ્લિપકાર્ટ', 'ફ્લીપકાર્ટ', 'फ्लिपकार्ट'],
  },
  {
    key: 'meesho',
    name: 'Meesho',
    url: 'https://www.meesho.com',
    androidPackage: 'com.meesho.supply',
    aliases: ['meesho', 'મીશો', 'મિશો', 'मीशो'],
  },
  {
    key: 'myntra',
    name: 'Myntra',
    url: 'https://www.myntra.com',
    androidPackage: 'com.myntra.android',
    aliases: ['myntra', 'મિન્ત્રા', 'મિંત્રા', 'मिंत्रा'],
  },
  {
    key: 'netflix',
    name: 'Netflix',
    url: 'https://www.netflix.com',
    androidPackage: 'com.netflix.mediaclient',
    aliases: ['netflix', 'net flix', 'નેટફ્લિક્સ', 'નેટફ્લીક્સ', 'नेटफ्लिक्स'],
  },
  {
    key: 'hotstar',
    name: 'JioHotstar',
    url: 'https://www.hotstar.com',
    androidPackage: 'in.startv.hotstar',
    aliases: ['hotstar', 'jiohotstar', 'jio hotstar', 'disney hotstar', 'હોટસ્ટાર', 'હૉટસ્ટાર', 'हॉटस्टार'],
  },
  {
    key: 'jiocinema',
    name: 'JioCinema',
    url: 'https://www.jiocinema.com',
    androidPackage: 'com.jio.media.ondemand',
    aliases: ['jiocinema', 'jio cinema', 'જિયો સિનેમા', 'જીઓ સિનેમા', 'जियो सिनेमा'],
  },
  {
    key: 'jiotv',
    name: 'JioTV',
    url: 'https://www.jiotv.com',
    androidPackage: 'com.jio.jioplay.tv',
    aliases: ['jiotv', 'jio tv', 'જિયો ટીવી', 'જીઓ ટીવી', 'जियो टीवी'],
  },
  {
    key: 'zomato',
    name: 'Zomato',
    url: 'https://www.zomato.com',
    androidPackage: 'com.application.zomato',
    aliases: ['zomato', 'ઝોમેટો', 'જોમેટો', 'ज़ोमैटो', 'जोमैटो'],
  },
  {
    key: 'swiggy',
    name: 'Swiggy',
    url: 'https://www.swiggy.com',
    androidPackage: 'in.swiggy.android',
    aliases: ['swiggy', 'સ્વિગી', 'સ્વીગી', 'स्विगी'],
  },
  {
    key: 'uber',
    name: 'Uber',
    url: 'https://m.uber.com',
    androidPackage: 'com.ubercab',
    aliases: ['uber', 'ઉબર', 'ઉબેર', 'उबर'],
  },
  {
    key: 'ola',
    name: 'Ola',
    url: 'https://book.olacabs.com',
    androidPackage: 'com.olacabs.customer',
    aliases: ['ola', 'ola cabs', 'ઓલા', 'ओला'],
  },
  {
    key: 'paytm',
    name: 'Paytm',
    url: 'https://paytm.com',
    androidPackage: 'net.one97.paytm',
    androidScheme: 'paytmmp',
    androidHost: 'pay',
    aliases: ['paytm', 'pay tm', 'પેટીએમ', 'પેટિએમ', 'પે ટીએમ', 'पेटीएम'],
  },
  {
    key: 'phonepe',
    name: 'PhonePe',
    url: 'https://www.phonepe.com',
    androidPackage: 'com.phonepe.app',
    androidScheme: 'phonepe',
    androidHost: 'pay',
    aliases: ['phonepe', 'phone pe', 'fonepe', 'ફોનપે', 'ફોન પે', 'फोनपे', 'फोन पे'],
  },
  {
    key: 'gpay',
    name: 'Google Pay',
    url: 'https://pay.google.com',
    androidPackage: 'com.google.android.apps.nbu.paisa.user',
    androidScheme: 'tez',
    androidHost: 'upi',
    aliases: ['google pay', 'gpay', 'g pay', 'ગૂગલ પે', 'ગુગલ પે', 'જીપે', 'गूगल पे', 'गुगल पे'],
  },
  {
    key: 'truecaller',
    name: 'Truecaller',
    url: 'https://www.truecaller.com',
    androidPackage: 'com.truecaller',
    aliases: ['truecaller', 'true caller', 'ટ્રુકોલર', 'ટ્રૂકોલર', 'ट्रूकॉलर'],
  },
  {
    key: 'playstore',
    name: 'Play Store',
    url: 'https://play.google.com/store',
    androidPackage: 'com.android.vending',
    aliases: ['play store', 'playstore', 'google play', 'પ્લે સ્ટોર', 'પ્લેસ્ટોર', 'प्ले स्टोर'],
  },
  {
    key: 'photos',
    name: 'Google Photos',
    url: 'https://photos.google.com',
    androidPackage: 'com.google.android.apps.photos',
    aliases: ['google photos', 'photos', 'gallery', 'ગેલેરી', 'ગેલરી', 'ફોટોઝ', 'ફોટો', 'गैलरी', 'फोटो'],
  },
  {
    key: 'calendar',
    name: 'Google Calendar',
    url: 'https://calendar.google.com',
    androidPackage: 'com.google.android.calendar',
    aliases: ['calendar', 'કેલેન્ડર', 'કૅલેન્ડર', 'कैलेंडर'],
  },
  {
    key: 'drive',
    name: 'Google Drive',
    url: 'https://drive.google.com',
    androidPackage: 'com.google.android.apps.docs',
    aliases: ['google drive', 'drive', 'ડ્રાઇવ', 'ગુગલ ડ્રાઇવ', 'गूगल ड्राइव'],
  },
  {
    key: 'calculator',
    name: 'Calculator',
    url: 'https://www.google.com/search?q=calculator',
    aliases: ['calculator', 'calc', 'કેલ્ક્યુલેટર', 'કેલ્સી', 'कैलकुलेटर'],
  },
  {
    key: 'chatgpt',
    name: 'ChatGPT',
    url: 'https://chatgpt.com',
    androidPackage: 'com.openai.chatgpt',
    aliases: ['chatgpt', 'chat gpt', 'ચેટજીપીટી', 'ચૅટજીપીટી'],
  },
  {
    key: 'pinterest',
    name: 'Pinterest',
    url: 'https://www.pinterest.com',
    androidPackage: 'com.pinterest',
    aliases: ['pinterest', 'પિન્ટરેસ્ટ', 'पिंटरेस्ट'],
  },
  {
    key: 'reddit',
    name: 'Reddit',
    url: 'https://www.reddit.com',
    androidPackage: 'com.reddit.frontpage',
    aliases: ['reddit', 'રેડિટ', 'रेडिट'],
  },
  {
    key: 'dialer',
    name: 'Phone Dialer',
    url: 'tel:',
    aliases: ['dialer', 'phone dialer', 'phone app', 'call app', 'ફોન ડાયલર', 'ડાયલર', 'डायलर'],
  },
  {
    key: 'messages',
    name: 'Messages',
    url: 'sms:',
    aliases: ['messages app', 'sms app', 'message app', 'મેસેજ એપ', 'મેસેજીસ', 'मैसेज ऐप'],
  },
];

export interface ParsedLocalCommand {
  action: AssistantAction;
  reply: string;
}

/**
 * Builds an Android intent:// deep-link URI with automatic browser fallback URL.
 * Supports both verified https:// App Links and custom native app schemes
 * (like whatsapp://, phonepe://, paytmmp://, tez://) so tapping opens the installed app directly.
 */
export function buildAndroidIntentUrl(
  webUrl: string,
  androidPackage?: string,
  androidScheme?: string,
  androidHost?: string
): string | undefined {
  if (!androidPackage) return undefined;
  const trimmed = webUrl.trim();
  const fallback = encodeURIComponent(trimmed);

  if (androidScheme) {
    const hostPath = (androidHost ?? '').replace(/^\/+/, '');
    return `intent://${hostPath}#Intent;scheme=${androidScheme};package=${androidPackage};S.browser_fallback_url=${fallback};end`;
  }

  const stripped = trimmed.replace(/^https?:\/\//i, '');
  return `intent://${stripped}#Intent;scheme=https;package=${androidPackage};S.browser_fallback_url=${fallback};end`;
}

export function isAndroidBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android/i.test(navigator.userAgent);
}

export function isMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);
}

export function isInsideIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function getBestLaunchTarget(action: AssistantAction): {
  url: string;
  openInNewTab: boolean;
} {
  const fallbackUrl = action.targetUrl || '';
  if (!fallbackUrl) {
    return { url: '', openInNewTab: false };
  }

  // Native device protocols (tel:, sms:, mailto:) should never open blank tabs
  if (/^(tel:|sms:|mailto:)/i.test(fallbackUrl)) {
    return { url: fallbackUrl, openInNewTab: false };
  }

  // On standalone Android (installed PWA or Chrome tab), direct user taps should use native intent:// deep-link
  if (action.androidIntentUrl && isAndroidBrowser() && !isInsideIframe()) {
    return { url: action.androidIntentUrl, openInNewTab: false };
  }

  return {
    url: fallbackUrl,
    openInNewTab: Boolean(action.openInNewTab),
  };
}

export function normalizePhoneNumber(raw: string): string {
  const trimmed = raw.trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  return hasPlus ? `+${digits}` : digits;
}

export function formatWhatsAppDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits;
}

export function findContactByQuery(
  query: string,
  contacts: readonly SavedContact[]
): SavedContact | null {
  const cleaned = query.trim().toLowerCase();
  if (!cleaned) return null;

  const exact = contacts.find((c) => c.name.trim().toLowerCase() === cleaned);
  if (exact) return exact;

  const partial = contacts.find((c) => {
    const name = c.name.trim().toLowerCase();
    return name.includes(cleaned) || cleaned.includes(name);
  });
  return partial ?? null;
}

export function findAppEntry(rawName: string): AppDirectoryEntry | null {
  const cleaned = rawName
    .trim()
    .toLowerCase()
    .replace(
      /^(?:(?:please|plz|bhai|bro|jara|zara|have|mare|mane|mara|mari|mera|meri|my|the|મારે|મને|મારા|મારી|પ્લીઝ|હવે|જરો|જરા|ભાઈ|मुझे|मेरे|मेरी|कृपया|जरा)\s+)+/i,
      ''
    )
    .replace(/^(?:phone\s+ma|mobile\s+ma|ફોનમાં|મોબાઇલમાં|फोन\s+में)\s+/i, '')
    .replace(/\s+(?:app|application|nu\s+app|no\s+app|ni\s+app|એપ|એપ્લિકેશન|ऐप)$/i, '')
    .trim();
  if (!cleaned) return null;

  // Pass 1: exact key, name, or alias match
  for (const app of APP_DIRECTORY) {
    if (
      app.key === cleaned ||
      app.name.toLowerCase() === cleaned ||
      app.aliases.some((alias) => cleaned === alias)
    ) {
      return app;
    }
  }

  // Pass 2: longest substring alias match (so "google maps" beats "google")
  let bestApp: AppDirectoryEntry | null = null;
  let bestLength = 0;
  for (const app of APP_DIRECTORY) {
    for (const alias of app.aliases) {
      // Avoid 2-char alias false positives like "ig" or "fb" matching inside unrelated words
      if (alias.length <= 2) continue;
      if (cleaned.includes(alias) && alias.length > bestLength) {
        bestApp = app;
        bestLength = alias.length;
      }
    }
  }
  return bestApp;
}

function localizedReply(
  language: VoiceLanguage,
  texts: { en: string; gu: string; hi: string }
): string {
  if (language === 'gu-IN') return texts.gu;
  if (language === 'hi-IN') return texts.hi;
  return texts.en;
}

function detectCommandLanguage(input: string, fallback: VoiceLanguage): VoiceLanguage {
  if (/[\u0A80-\u0AFF]/.test(input)) return 'gu-IN';
  if (/[\u0900-\u097F]/.test(input)) return 'hi-IN';
  if (
    /\b(khol|kholo|kholi|kholde|kholdo|kholjo|kholvu|kholvanu|kar|kr|kro|karde|krde|kardo|krdo|karjo|karvu|karvanu|kari|lagav|lakh|batav|chalav|chalu|ne call|par call|ne message|ne massage|ne whatsapp)\b/i.test(
      input
    )
  ) {
    if (
      /\b(ne|no|ni|nu|khol|kholi|kholjo|kholvu|kholvanu|lagav|lakh|batav|chalav|kro|kr|krde|krdo|karjo|karvu|karvanu|kari|aap|aapo)\b/i.test(
        input
      )
    ) {
      return 'gu-IN';
    }
  }
  return fallback;
}

export function buildOpenAppAction(
  appNameOrUrl: string,
  language: VoiceLanguage
): ParsedLocalCommand {
  const raw = appNameOrUrl
    .trim()
    .replace(/[.?!।,]+$/g, '')
    .trim();
  const matched = findAppEntry(raw);
  if (matched) {
    const isDirectProtocol = /^(tel:|sms:|mailto:)/i.test(matched.url);
    return {
      action: {
        type: 'open_app',
        label: `Open ${matched.name}`,
        subtitle: isDirectProtocol
          ? `Launch ${matched.name}`
          : matched.url.replace(/^https?:\/\//, ''),
        targetUrl: matched.url,
        androidIntentUrl: isDirectProtocol
          ? undefined
          : buildAndroidIntentUrl(
              matched.url,
              matched.androidPackage,
              matched.androidScheme,
              matched.androidHost
            ),
        openInNewTab: !isDirectProtocol,
        appKey: matched.key,
      },
      reply: localizedReply(language, {
        en: `Opening ${matched.name} for you now.`,
        gu: `તમારા માટે ${matched.name} ખોલી રહ્યો છું.`,
        hi: `आपके लिए ${matched.name} खोल रहा हूँ।`,
      }),
    };
  }

  // Direct domain / URL detection (e.g. wikipedia.org, bcci.tv)
  const domainMatch = raw.match(/^(?:https?:\/\/)?([a-z0-9-]+(?:\.[a-z]{2,})+(?:\/\S*)?)$/i);
  if (domainMatch) {
    const cleanUrl = raw.startsWith('http') ? raw : `https://${domainMatch[1]}`;
    return {
      action: {
        type: 'open_app',
        label: `Open ${domainMatch[1]}`,
        subtitle: domainMatch[1],
        targetUrl: cleanUrl,
        openInNewTab: true,
      },
      reply: localizedReply(language, {
        en: `Opening ${domainMatch[1]} now.`,
        gu: `${domainMatch[1]} ખોલી રહ્યો છું.`,
        hi: `${domainMatch[1]} खोल रहा हूँ।`,
      }),
    };
  }

  // Unknown app: launch via Google Search / Play Store lookup
  const encoded = encodeURIComponent(raw);
  return {
    action: {
      type: 'open_app',
      label: `Open ${raw}`,
      subtitle: `Find & open ${raw}`,
      targetUrl: `https://www.google.com/search?q=${encoded}`,
      openInNewTab: true,
      query: raw,
    },
    reply: localizedReply(language, {
      en: `Opening ${raw} for you.`,
      gu: `તમારા માટે ${raw} ખોલી રહ્યો છું.`,
      hi: `आपके लिए ${raw} खोल रहा हूँ।`,
    }),
  };
}

export function buildCallAction(
  targetRaw: string,
  contacts: readonly SavedContact[],
  language: VoiceLanguage
): ParsedLocalCommand {
  const cleaned = targetRaw.trim();
  const digits = normalizePhoneNumber(cleaned);

  if (digits.replace(/\D/g, '').length >= 3 && /^[\d\s+\-()]+$/.test(cleaned)) {
    return {
      action: {
        type: 'make_call',
        label: `Call ${digits}`,
        subtitle: 'Tap to dial immediately',
        targetUrl: `tel:${digits}`,
        openInNewTab: false,
        phoneNumber: digits,
      },
      reply: localizedReply(language, {
        en: `Calling ${digits} now.`,
        gu: `${digits} પર કૉલ કરી રહ્યો છું.`,
        hi: `${digits} पर कॉल कर रहा हूँ।`,
      }),
    };
  }

  const embeddedPhone = cleaned.match(/(\+?\d[\d\s-]{6,15}\d)/);
  if (embeddedPhone) {
    const normalized = normalizePhoneNumber(embeddedPhone[1]);
    return {
      action: {
        type: 'make_call',
        label: `Call ${normalized}`,
        subtitle: 'Tap to dial immediately',
        targetUrl: `tel:${normalized}`,
        openInNewTab: false,
        phoneNumber: normalized,
      },
      reply: localizedReply(language, {
        en: `Calling ${normalized} now.`,
        gu: `${normalized} પર કૉલ કરી રહ્યો છું.`,
        hi: `${normalized} पर कॉल कर रहा हूँ।`,
      }),
    };
  }

  const matchedContact = findContactByQuery(cleaned, contacts);
  if (matchedContact) {
    const normalized = normalizePhoneNumber(matchedContact.phone);
    return {
      action: {
        type: 'make_call',
        label: `Call ${matchedContact.name}`,
        subtitle: normalized,
        targetUrl: `tel:${normalized}`,
        openInNewTab: false,
        contactName: matchedContact.name,
        phoneNumber: normalized,
      },
      reply: localizedReply(language, {
        en: `Calling ${matchedContact.name} (${normalized}).`,
        gu: `${matchedContact.name} (${normalized}) ને કૉલ કરી રહ્યો છું.`,
        hi: `${matchedContact.name} (${normalized}) को कॉल कर रहा हूँ।`,
      }),
    };
  }

  const displayName = cleaned || 'Contact';
  return {
    action: {
      type: 'make_call',
      label: `Call ${displayName}`,
      subtitle: 'Pick from phone contacts or enter number',
      contactName: displayName,
      needsPhoneNumber: true,
    },
    reply: localizedReply(language, {
      en: `I don't have a saved phone number for ${displayName} yet. Pick from phone contacts or enter the number below.`,
      gu: `${displayName} નો ફોન નંબર હજુ સેવ નથી. નીચેથી ફોન કોન્ટેક્ટ પસંદ કરો અથવા નંબર નાખો.`,
      hi: `${displayName} का फोन नंबर अभी सेव नहीं है। नीचे से फोन कॉन्टैक्ट चुनें या नंबर दर्ज करें।`,
    }),
  };
}

export function buildWhatsAppAction(
  targetRaw: string,
  messageText: string,
  contacts: readonly SavedContact[],
  language: VoiceLanguage
): ParsedLocalCommand {
  const cleaned = targetRaw.trim();
  const msg = messageText.trim();
  const matchedContact = findContactByQuery(cleaned, contacts);
  const rawPhone = matchedContact ? matchedContact.phone : cleaned;
  const waDigits = formatWhatsAppDigits(rawPhone);

  if (waDigits.length >= 7) {
    const displayName = matchedContact ? matchedContact.name : normalizePhoneNumber(rawPhone);
    const query = msg ? `?text=${encodeURIComponent(msg)}` : '';
    const webUrl = `https://wa.me/${waDigits}${query}`;
    return {
      action: {
        type: 'send_whatsapp',
        label: `WhatsApp ${displayName}`,
        subtitle: msg ? `"${msg}"` : `Open chat with ${displayName}`,
        targetUrl: webUrl,
        androidIntentUrl: buildAndroidIntentUrl(webUrl, 'com.whatsapp'),
        openInNewTab: true,
        contactName: matchedContact?.name,
        phoneNumber: normalizePhoneNumber(rawPhone),
        messageText: msg || undefined,
      },
      reply: localizedReply(language, {
        en: msg
          ? `Opening WhatsApp to message ${displayName}: "${msg}".`
          : `Opening WhatsApp chat with ${displayName}.`,
        gu: msg
          ? `${displayName} ને WhatsApp પર મેસેજ મોકલવા ખોલી રહ્યો છું: "${msg}".`
          : `${displayName} સાથે WhatsApp ચેટ ખોલી રહ્યો છું.`,
        hi: msg
          ? `${displayName} को WhatsApp पर संदेश भेजने के लिए खोल रहा हूँ: "${msg}"।`
          : `${displayName} के साथ WhatsApp चैट खोल रहा हूँ।`,
      }),
    };
  }

  if (cleaned) {
    return {
      action: {
        type: 'send_whatsapp',
        label: `WhatsApp ${cleaned}`,
        subtitle: msg ? `Message: "${msg}"` : 'Pick from phone contacts or enter number',
        contactName: cleaned,
        messageText: msg || undefined,
        needsPhoneNumber: true,
      },
      reply: localizedReply(language, {
        en: `Pick ${cleaned} from phone contacts or enter their number below to open WhatsApp.`,
        gu: `${cleaned} નો નંબર નીચેથી પસંદ કરો અથવા નાખો એટલે WhatsApp ખૂલી જશે.`,
        hi: `${cleaned} का नंबर नीचे से चुनें या दर्ज करें ताकि WhatsApp खुल सके।`,
      }),
    };
  }

  return buildOpenAppAction('whatsapp', language);
}

export function buildSmsAction(
  targetRaw: string,
  messageText: string,
  contacts: readonly SavedContact[],
  language: VoiceLanguage
): ParsedLocalCommand {
  const cleaned = targetRaw.trim();
  const msg = messageText.trim();
  const matchedContact = findContactByQuery(cleaned, contacts);
  const rawPhone = matchedContact ? matchedContact.phone : cleaned;
  const normalized = normalizePhoneNumber(rawPhone);

  if (
    normalized.replace(/\D/g, '').length >= 3 &&
    (matchedContact || /^[\d\s+\-()]+$/.test(rawPhone))
  ) {
    const displayName = matchedContact ? matchedContact.name : normalized;
    const url = msg ? `sms:${normalized}?body=${encodeURIComponent(msg)}` : `sms:${normalized}`;
    return {
      action: {
        type: 'send_sms',
        label: `Message ${displayName}`,
        subtitle: msg ? `"${msg}"` : normalized,
        targetUrl: url,
        openInNewTab: false,
        contactName: matchedContact?.name,
        phoneNumber: normalized,
        messageText: msg || undefined,
      },
      reply: localizedReply(language, {
        en: msg
          ? `Opening Messages to send "${msg}" to ${displayName}.`
          : `Opening Messages for ${displayName}.`,
        gu: msg
          ? `${displayName} ને મેસેજ મોકલવા ખોલી રહ્યો છું: "${msg}".`
          : `${displayName} ને મેસેજ કરવા ખોલી રહ્યો છું.`,
        hi: msg
          ? `${displayName} को संदेश भेजने के लिए खोल रहा हूँ: "${msg}"।`
          : `${displayName} को संदेश भेजने के लिए खोल रहा हूँ।`,
      }),
    };
  }

  const displayName = cleaned || 'Contact';
  return {
    action: {
      type: 'send_sms',
      label: `Message ${displayName}`,
      subtitle: msg ? `Message: "${msg}"` : 'Pick from phone contacts or enter number',
      contactName: displayName,
      messageText: msg || undefined,
      needsPhoneNumber: true,
    },
    reply: localizedReply(language, {
      en: `I couldn't find ${displayName} in your synced contacts yet. Pick from your phone contacts or enter the number below.`,
      gu: `${displayName} તમારા સિંક કરેલા કોન્ટેક્ટમાં નથી. નીચેથી ફોન કોન્ટેક્ટ પસંદ કરો અથવા નંબર નાખો.`,
      hi: `${displayName} आपके सिंक किए गए कॉन्टैक्ट्स में नहीं मिला। नीचे से फोन कॉन्टैक्ट चुनें या नंबर दर्ज करें।`,
    }),
  };
}

export function buildTimerAction(
  durationSeconds: number,
  labelText: string | undefined,
  language: VoiceLanguage
): ParsedLocalCommand {
  const clamped = Math.max(5, Math.min(24 * 60 * 60, Math.round(durationSeconds)));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  const humanDuration =
    mins > 0 && secs > 0
      ? `${mins}m ${secs}s`
      : mins > 0
        ? `${mins} ${mins === 1 ? 'minute' : 'minutes'}`
        : `${secs} ${secs === 1 ? 'second' : 'seconds'}`;

  return {
    action: {
      type: 'set_timer',
      label: labelText ? `Timer: ${labelText}` : `Timer (${humanDuration})`,
      subtitle: `Counting down ${humanDuration}`,
      durationSeconds: clamped,
    },
    reply: localizedReply(language, {
      en: `Timer started for ${humanDuration}. I'll alert you when time is up.`,
      gu: `${humanDuration} નું ટાઈમર શરૂ કરી દીધું છે. સમય પૂરો થશે એટલે જાણ કરીશ.`,
      hi: `${humanDuration} का टाइमर शुरू कर दिया है। समय पूरा होने पर बता दूँगा।`,
    }),
  };
}

function cleanSpokenCommandInput(rawInput: string): string {
  let cleaned = rawInput
    .trim()
    .replace(/[.?!।,]+$/g, '')
    .trim();

  // Strip optional leading wake-word address ("Mr Solanki ...", "Hey Solanki ...", "મિસ્ટર સોલંકી ...")
  cleaned = cleaned
    .replace(
      /^(?:(?:hey|hi|ok|okay|hello|હેલો|હે|ઓકે)\s+)?(?:mr\.?\s+solanki|mister\s+solanki|mr\s+solanki\s+ai|solanki\s+ai|મિસ્ટર\s*સોલંકી(?:\s*એઆઈ)?|શ્રી\s*સોલંકી|मिस्टर\s*सोलंकी(?:\s*एआई)?)[,:\s]+/i,
      ''
    )
    .trim();

  return cleaned;
}

const OPEN_VERB_SUFFIX_PATTERN =
  /^(.+?)\s+(?:app\s+|એપ\s+|ऐप\s+)?(?:khol(?:o|de|do|jo|ne|i|v(?:u|anu|ano|ani)?(?:\s*che)?|av(?:u|anu|ano|ani|nh|jo|i)?(?:\s*(?:che|de|do|aap|aapo))?|na\s*hai)?|khol\s*(?:de|do|ne|aap|aapo|kar|kro|karo|car|core)|kholi(?:ne)?\s*(?:de|do|aap|aapo|aape|ne\s*aap|ne\s*aapo)?|open\s*(?:kar|kr|kro|karo|car|core|cur|gar|karde|krde|kardo|krdo|karjo|krjo|karne|krne|karv(?:u|anu)(?:\s*che)?|krv(?:u|anu)(?:\s*che)?|karavi\s*(?:de|do|aap|aapo)|kar\s*de|kr\s*de|kri\s*de|krine\s*(?:de|do|aap|aapo)?|kari\s*de|kari\s*do|kari\s*aap|kari\s*aapo|kar\s*do|kr\s*do|kar\s*ne|karo\s*ne)?|openkar|openkro|chalu\s*(?:kar|kr|kro|karo|car|core|karde|krde|kardo|krdo|karjo|kar\s*de|kr\s*de|kri\s*de|krine\s*(?:de|do|aap|aapo)?|kari\s*de|kari\s*aap|kari\s*aapo|kar\s*do|karo\s*ne)?|start\s*(?:kar|kr|kro|karo|car|karde|krde)?|launch\s*(?:kar|kr|kro|karo|car)?|ખોલ(?:ો|જે|જો|વું\s*છે|વાનું\s*છે|ાવ(?:ું|વાનું|ી\s*દે|ી\s*આપ(?:ો)?)?|ો\s*ને)?|ખોલી\s*(?:દે|દો|આપ|આપો|આપે)|ખોલીને\s*(?:આપ|આપો)|ઓપન(?:\s*(?:કર|કરો|કરજે|કરજો|કરી\s*દે|કરી\s*દો|કરી\s*આપ|કરી\s*આપો|કરો\s*ને|કરવું\s*છે|કરવાનું\s*છે))?|ચાલુ\s*(?:કર|કરો|કરજે|કરજો|કરી\s*દે|કરી\s*દો|કરી\s*આપ|કરી\s*આપો|કરો\s*ને)|खोल(?:ो|िए|ना\s*है)?|खोल\s*(?:दो|दे|दीजिए)|ओपन(?:\s*(?:कर|करो|कर\s*दो|कर\s*दे|करिए|कर\s*दीजिए))?|चालू\s*(?:कर|करो|कर\s*दो|कर\s*दे))(?:\s+(?:ne|bhai|bro|please|plz|ને|ભાઈ|પ્લીઝ))?$/i;

const OPEN_VERB_PREFIX_PATTERN =
  /^(?:(?:please|plz|bhai|bro|jara|zara|have|મારે|મને|પ્લીઝ|હવે|कृपया|जरा)\s+)*(?:open(?:\s+(?:kar|kr|kro|karo|car|core|karde|krde|kar\s*de|kar\s*do|kri\s*de|krine\s*aap|kari\s*aap))?|launch|start(?:\s+(?:kar|kr|kro|karo))?|khol(?:o|de|do|i\s*de|i\s*aap|i\s*aapo|av(?:i\s*de|i\s*aap)?)?|chalu\s*(?:kar|kr|kro|karo|karde|krde|kri\s*de)?|ઓપન(?:\s+(?:કર|કરો|કરી\s*દે|કરી\s*આપો))?|ખોલ(?:ો|ાવો)?|ખોલી\s*(?:દે|આપ|આપો)|ચાલુ\s*(?:કર|કરો)|ओपन(?:\s+(?:कर|करो|कर\s*दो))?|खोल(?:ो|\s+दो)?|चालू\s*(?:कर|करो))\s+(?:the\s+|my\s+|mari\s+|mara\s+)?(.+?)(?:\s+(?:app|kar|kr|kro|karo|car|core|de|do|ne|aap|aapo|એપ|કર|કરો|ને|ऐप|करो))?$/i;

// English-STT phonetic mishearings of Gujarati/Hindi "khol" after a known app name
// e.g. "YouTube khol" -> "YouTube coal/cold/hole/call", "WhatsApp khol" -> "WhatsApp hole/cold"
const STT_KHOL_MISHEAR_PATTERN =
  /^(.+?)\s+(?:app\s+)?(call|coal|cold|hole|whole|cool|kohl|cole|goal)(?:\s+(?:de|do|kar|karo|car|please|plz|ne))?$/i;

function normalizeOpenAppCandidate(raw: string): string {
  const trimmed = raw.trim();
  if (/^what'?s\s+up$/i.test(trimmed)) {
    return 'whatsapp';
  }
  return trimmed;
}

const GENERIC_OPEN_VERB_HINT =
  /(?:open|launch|start|khol|chalu|ખોલ|ઓપન|ચાલુ|खोल|ओपन|चालू)/i;

/**
 * Fast, deterministic multilingual command parser for instant execution of
 * voice and text commands in English, Gujarati (Unicode + Romanized), and Hindi (Unicode + Hinglish).
 * Returns null if the message is general conversation or complex and should be handled by Gemini.
 */
export function parseLocalVoiceCommand(
  rawInput: string,
  contacts: readonly SavedContact[],
  preferredLanguage: VoiceLanguage
): ParsedLocalCommand | null {
  const text = cleanSpokenCommandInput(rawInput);
  if (!text || text.length > 260) return null;

  const lang = detectCommandLanguage(text, preferredLanguage);

  // 1. In-app controls (Settings / Setting, Lock, New Chat)
  if (
    /^(?:(?:open|launch|khol|kholo|ઓપન|ખોલ|ખોલો|ओपन|खोल|खोलो)\s+(?:app\s+)?settings?|settings?\s+(?:khol|kholo|khol\s*de|kholde|open|open\s*kar|open\s*kr|open\s*kro|open\s*karo|open\s*krde|open\s*karde|chalu\s*kar|ખોલ|ખોલો|ઓપન\s*કર(?:ો)?|खोल|खोलो|ओपन\s*कर(?:ो)?)|સેટિંગ(?:્સ)?\s*(?:ખોલ(?:ો)?|ઓપન(?:\s*કર(?:ો)?)?)|सेटिंग(?:्स)?\s*(?:खोल(?:ो)?|ओपन(?:\s*कर(?:ो)?)?))$/i.test(
      text
    )
  ) {
    return {
      action: {
        type: 'app_control',
        label: 'Open Settings',
        subtitle: 'Opening app settings',
        controlCommand: 'open_settings',
      },
      reply: localizedReply(lang, {
        en: 'Opening App Settings now.',
        gu: 'એપ સેટિંગ્સ ખોલી રહ્યો છું.',
        hi: 'ऐप सेटिंग्स खोल रहा हूँ।',
      }),
    };
  }

  if (
    /^(?:lock\s+(?:the\s+)?app|app\s+lock\s*(?:kar|kr|kro|karo|kar\s*de|krde|karde)?|એપ\s*લોક\s*કર(?:ો)?|ऐप\s*लॉक\s*कर(?:ो)?)$/i.test(
      text
    )
  ) {
    return {
      action: {
        type: 'app_control',
        label: 'Lock App',
        subtitle: 'Engaging PIN lock screen',
        controlCommand: 'lock_app',
      },
      reply: localizedReply(lang, {
        en: 'Locking the app now.',
        gu: 'એપ લોક કરી રહ્યો છું.',
        hi: 'ऐप लॉक कर रहा हूँ।',
      }),
    };
  }

  if (
    /^(?:new\s+chat|start\s+new\s+chat|navi\s+chat|નવી\s*ચેટ|नई\s*चैट)$/i.test(text)
  ) {
    return {
      action: {
        type: 'app_control',
        label: 'New Chat',
        subtitle: 'Starting a fresh conversation',
        controlCommand: 'new_chat',
      },
      reply: localizedReply(lang, {
        en: 'Starting a new conversation.',
        gu: 'નવી વાતચીત શરૂ કરી રહ્યો છું.',
        hi: 'नई बातचीत शुरू कर रहा हूँ।',
      }),
    };
  }

  // 1b. Instant 0ms local time & date checks
  if (
    /^(?:what(?:'s|\s+is)?\s+(?:the\s+)?time(?:\s+now)?|time\s+(?:su|shu|kya|ketla)\s*(?:thayo|che|hai|baje)?|ketla\s+vagya|kitne\s+baje\s*(?:hai|hain)?|સમય\s*શું\s*થયો|કેટલા\s*વાગ્યા|कितने\s*बजे\s*हैं)$/i.test(
      text
    )
  ) {
    const timeStr = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return {
      action: {
        type: 'app_control',
        label: `Current Time: ${timeStr}`,
        subtitle: 'Instant local time',
      },
      reply: localizedReply(lang, {
        en: `It is ${timeStr} right now.`,
        gu: `અત્યારે ${timeStr} વાગ્યા છે.`,
        hi: `अभी ${timeStr} बजे हैं।`,
      }),
    };
  }

  if (
    /^(?:what(?:'s|\s+is)?\s+(?:today'?s?\s+)?date|aaje\s+(?:su|shu|kya)\s*(?:tarikh|date|var)\s*(?:che|hai)?|aaj\s+(?:kya|konsi)\s*(?:tarikh|date)\s*(?:hai)?|આજે\s*કઈ\s*તારીખ\s*છે|आज\s*क्या\s*तारीख\s*है)$/i.test(
      text
    )
  ) {
    const dateStr = new Date().toLocaleDateString([], {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    return {
      action: {
        type: 'app_control',
        label: dateStr,
        subtitle: "Today's date",
      },
      reply: localizedReply(lang, {
        en: `Today is ${dateStr}.`,
        gu: `આજે ${dateStr} છે.`,
        hi: `आज ${dateStr} है।`,
      }),
    };
  }

  // 2. Timer / Countdown commands
  const timerRegex =
    /(?:set\s+(?:a\s+)?timer\s+(?:for\s+)?(\d+)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)|(\d+)\s*(seconds?|secs?|minutes?|mins?|minute|second|મિનિટ|સેકન્ડ|मिनट|सेकंड)\s*(?:no|na|ni|ka|ki|નું|નો|का)?\s*(?:timer|ટાઈમર|टाइमर)\s*(?:lagav|lagao|start|set|કરો|લગાવ|લગાવો|लगाओ|शुरू)?)/i;
  const timerMatch = text.match(timerRegex);
  if (timerMatch) {
    const amount = Number(timerMatch[1] ?? timerMatch[3]);
    const unitRaw = (timerMatch[2] ?? timerMatch[4] ?? 'minutes').toLowerCase();
    if (Number.isFinite(amount) && amount > 0) {
      let multiplier = 60;
      if (/^(?:sec|સેક|सेक)/.test(unitRaw)) multiplier = 1;
      else if (/^(?:hour|hr)/.test(unitRaw)) multiplier = 3600;
      return buildTimerAction(amount * multiplier, undefined, lang);
    }
  }

  // 3. Phone Call commands (English, Gujarati, Romanized Gujarati, Hindi, Hinglish)
  const callEn = text.match(
    /^(?:please\s+)?(?:make\s+a\s+)?(?:phone\s+)?(?:call|dial|ring)\s+(?:to\s+)?(.+)$/i
  );
  if (callEn && callEn[1]) {
    const target = callEn[1].replace(/\s+(?:now|please|kar|kr|kro|karo)$/i, '').trim();
    if (target) {
      return buildCallAction(target, contacts, lang);
    }
  }

  const callIndic = text.match(
    /^(.+?)\s+(?:ne|par|pe|ko|ને|પર|કો|को|पर)\s+(?:call|phone|fone|કૉલ|કોલ|ફોન|कॉल|फोन)\s*(?:kar|kr|kro|karo|kar\s*de|krde|karde|kari\s*de|lagav|lagao|કરો|કર|લગાવ|લગાવો|करो|लगाओ)?$/i
  );
  if (callIndic && callIndic[1]) {
    const target = callIndic[1].trim();
    if (target) {
      return buildCallAction(target, contacts, lang);
    }
  }

  // 4. Open App commands (checked BEFORE waEn so "WhatsApp open kar" / "WhatsApp khol de" always opens WhatsApp!)
  const openSuffixEarly = text.match(OPEN_VERB_SUFFIX_PATTERN);
  if (openSuffixEarly && openSuffixEarly[1]) {
    const candidate = normalizeOpenAppCandidate(openSuffixEarly[1]);
    // Avoid stealing "Papa ne whatsapp kar" or "YouTube par garba chalav"
    if (!/\s+(?:ne|ko|par|pe|ને|કો|પર|को|पर)\s+/i.test(candidate)) {
      return buildOpenAppAction(candidate, lang);
    }
  }

  const openPrefixEarly = text.match(OPEN_VERB_PREFIX_PATTERN);
  if (
    openPrefixEarly &&
    openPrefixEarly[1] &&
    !/^(?:maps?\s+(?:for|to))\s+/i.test(openPrefixEarly[1])
  ) {
    return buildOpenAppAction(normalizeOpenAppCandidate(openPrefixEarly[1]), lang);
  }

  // 4b. Phonetic English-STT mishearings of "<KnownApp> khol" (e.g. "YouTube coal", "Instagram cold", "WhatsApp hole", "PhonePe call")
  const sttKholMatch = text.match(STT_KHOL_MISHEAR_PATTERN);
  if (sttKholMatch && sttKholMatch[1] && sttKholMatch[2]) {
    const rawCandidate = normalizeOpenAppCandidate(sttKholMatch[1]);
    const verb = sttKholMatch[2].toLowerCase();
    if (
      !/\s+(?:ne|ko|par|pe|ને|કો|પર|को|पर)\s+/i.test(rawCandidate) &&
      rawCandidate.split(/\s+/).length <= 3
    ) {
      const matchedKnown = findAppEntry(rawCandidate);
      if (
        matchedKnown &&
        !(verb === 'call' && (matchedKnown.key === 'whatsapp' || matchedKnown.key === 'dialer'))
      ) {
        return buildOpenAppAction(matchedKnown.name, lang);
      }
    }
  }

  // 5. WhatsApp message commands
  const waEn = text.match(
    /^(?:send\s+)?(?:a\s+)?whatsapp\s+(?:message\s+)?(?:to\s+)?([^\s,]+(?:\s+[^\s,]+)?)(?:\s+(?:saying|message|text|:|-)\s+(.+))?$/i
  );
  if (
    waEn &&
    waEn[1] &&
    !/^(?:open|khol|kholo|kholde|chalu|start|launch|app)\b/i.test(waEn[1].trim())
  ) {
    return buildWhatsAppAction(waEn[1], waEn[2] ?? '', contacts, lang);
  }

  const waIndic = text.match(
    /^(.+?)\s+(?:ne|ko|ને|को)\s+(?:whatsapp|વોટ્સએપ|વ્હોટ્સએપ|व्हाट्सएप)\s*(?:message|massage|msg|મેસેજ|मैसेज)?\s*(?:kar|kr|kro|karo|bhej|bhejo|moklo|મોકલો|કર|કરો|भेजो|करो)?(?:\s+(?:ke|ki|કે|कि)\s+(.+))?$/i
  );
  if (waIndic && waIndic[1]) {
    return buildWhatsAppAction(waIndic[1], waIndic[2] ?? '', contacts, lang);
  }

  // 5b. SMS / Message commands
  const smsEn = text.match(
    /^(?:send\s+)?(?:an?\s+)?(?:sms|text|message|msg)\s+(?:to\s+)?([^\s,]+(?:\s+[^\s,]+)?)(?:\s+(?:saying|that|:|-)\s+(.+))?$/i
  );
  if (smsEn && smsEn[1]) {
    return buildSmsAction(smsEn[1], smsEn[2] ?? '', contacts, lang);
  }

  const smsIndic = text.match(
    /^(.+?)\s+(?:ne|ko|par|ને|પર|को|पर)\s+(?:message|massage|msg|sms|મેસેજ|मैसेज|संदेश)\s*(?:kar|kr|kro|karo|bhej|bhejo|moklo|મોકલો|કર|કરો|भेजो|करो)?(?:\s+(?:ke|ki|કે|कि)\s+(.+))?$/i
  );
  if (smsIndic && smsIndic[1]) {
    return buildSmsAction(smsIndic[1], smsIndic[2] ?? '', contacts, lang);
  }

  // 6. YouTube Play / Search commands
  const ytEn = text.match(
    /^(?:play|search\s+on\s+youtube|youtube\s+play)\s+(.+?)(?:\s+on\s+youtube)?$/i
  );
  if (ytEn && ytEn[1] && /youtube|song|garba|music|video|bhajan|aarti|gana/i.test(text)) {
    const query = ytEn[1].replace(/\s+on\s+youtube$/i, '').trim();
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
    return {
      action: {
        type: 'play_youtube',
        label: 'Play on YouTube',
        subtitle: query,
        targetUrl: url,
        androidIntentUrl: buildAndroidIntentUrl(url, 'com.google.android.youtube'),
        openInNewTab: true,
        query,
      },
      reply: localizedReply(lang, {
        en: `Opening YouTube to play "${query}".`,
        gu: `YouTube પર "${query}" ચલાવવા ખોલી રહ્યો છું.`,
        hi: `YouTube पर "${query}" चलाने के लिए खोल रहा हूँ।`,
      }),
    };
  }

  const ytIndic = text.match(
    /^(?:youtube|યુટ્યુબ|યૂટ્યૂબ|યુટુબ|यूट्यूब)\s+(?:par|pe|ma|પર|માં|पर|में)\s+(.+?)\s*(?:chalav|chalao|play|search|વગાડ|ચલાવ|ચલાવો|चलाओ|सर्च)?$/i
  );
  if (ytIndic && ytIndic[1]) {
    const query = ytIndic[1].trim();
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
    return {
      action: {
        type: 'play_youtube',
        label: 'Play on YouTube',
        subtitle: query,
        targetUrl: url,
        androidIntentUrl: buildAndroidIntentUrl(url, 'com.google.android.youtube'),
        openInNewTab: true,
        query,
      },
      reply: localizedReply(lang, {
        en: `Opening YouTube for "${query}".`,
        gu: `YouTube પર "${query}" ખોલી રહ્યો છું.`,
        hi: `YouTube पर "${query}" खोल रहा हूँ।`,
      }),
    };
  }

  // 7. Google Maps / Directions commands
  const mapsEn = text.match(
    /^(?:navigate\s+to|directions\s+to|show\s+map\s+(?:of|for)|open\s+maps?\s+(?:for|to))\s+(.+)$/i
  );
  if (mapsEn && mapsEn[1]) {
    const place = mapsEn[1].trim();
    const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;
    return {
      action: {
        type: 'open_maps',
        label: `Maps: ${place}`,
        subtitle: 'Open in Google Maps',
        targetUrl: url,
        androidIntentUrl: buildAndroidIntentUrl(url, 'com.google.android.apps.maps'),
        openInNewTab: true,
        query: place,
      },
      reply: localizedReply(lang, {
        en: `Opening Google Maps for ${place}.`,
        gu: `${place} માટે Google Maps ખોલી રહ્યો છું.`,
        hi: `${place} के लिए Google Maps खोल रहा हूँ।`,
      }),
    };
  }

  // 8. Google Search commands
  const searchEn = text.match(/^(?:search\s+(?:google\s+)?(?:for\s+)?|google\s+)(.+)$/i);
  if (searchEn && searchEn[1] && !/^(?:open|khol|kholo|maps|pay|drive|calendar|photos)/i.test(searchEn[1])) {
    const query = searchEn[1].trim();
    return {
      action: {
        type: 'search_web',
        label: 'Search Google',
        subtitle: query,
        targetUrl: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
        openInNewTab: true,
        query,
      },
      reply: localizedReply(lang, {
        en: `Searching Google for "${query}".`,
        gu: `Google પર "${query}" શોધી રહ્યો છું.`,
        hi: `Google पर "${query}" खोज रहा हूँ।`,
      }),
    };
  }

  // 9. Quick Note / Reminder commands
  const noteMatch = text.match(
    /^(?:take\s+a\s+note|add\s+note|save\s+note|remind\s+me(?:\s+to)?|note\s+lakh(?:o)?(?:\s+ke)?|નોટ\s*લખ(?:ો)?(?:\s+કે)?|नोट\s*लिख(?:ो)?(?:\s+कि)?)\s+(.+)$/i
  );
  if (noteMatch && noteMatch[1]) {
    const noteText = noteMatch[1].trim();
    return {
      action: {
        type: 'add_note',
        label: 'Note Saved',
        subtitle: noteText,
        noteText,
      },
      reply: localizedReply(lang, {
        en: `Saved note: "${noteText}".`,
        gu: `નોટ સેવ કરી દીધી છે: "${noteText}".`,
        hi: `नोट सेव कर दिया गया है: "${noteText}"।`,
      }),
    };
  }

  // 10. Natural conversational open-app fallback (e.g., "mara phone ma Instagram chalu kar", "YouTube nu app jara kholi aapo ne")
  if (GENERIC_OPEN_VERB_HINT.test(text) && text.length <= 75) {
    const matchedKnownApp = findAppEntry(text);
    if (matchedKnownApp) {
      return buildOpenAppAction(matchedKnownApp.name, lang);
    }
  }

  // 11. Direct exact app name command (e.g., user just speaks "YouTube", "WhatsApp", "ઇન્સ્ટાગ્રામ")
  const exactDirectApp = APP_DIRECTORY.find((app) => {
    const lower = text.toLowerCase();
    return (
      app.key === lower ||
      app.name.toLowerCase() === lower ||
      app.aliases.some((alias) => lower === alias)
    );
  });
  if (exactDirectApp) {
    return buildOpenAppAction(exactDirectApp.name, lang);
  }

  return null;
}

export interface TriggerLaunchResult {
  launched: boolean;
  needsManualTap: boolean;
}

export interface ActionLaunchContext {
  inIframe: boolean;
  onAndroid: boolean;
  hasUserGesture: boolean;
  initiatedByVoice: boolean;
  keepHostAlive?: boolean;
}

export interface ActionLaunchPlan {
  mode: 'none' | 'location_assign' | 'anchor';
  url: string;
  openInNewTab: boolean;
  launched: boolean;
  needsManualTap: boolean;
}

/**
 * Pure launch planner for external apps, websites, and native device protocols.
 * Never relies on window.open.
 *
 * - For voice or async AI responses (no active direct tap gesture) in a standalone tab/PWA
 *   (both mobile AND desktop), browsers silently block `target="_blank"` clicks as pop-ups
 *   and Android Chromium drops `intent://` from async callbacks. Using same-tab
 *   `window.location.assign(httpsUrl)` opens the destination reliably every time.
 * - For genuine direct tap/submit gestures (`!initiatedByVoice && hasUserGesture`):
 *   Android standalone uses `intent://` to launch the native installed app directly;
 *   desktop/iOS uses a `<a target="_blank">` click so the assistant tab stays open.
 * - Inside an iframe (such as a preview pane), we never call `location.assign` on external
 *   `https://` sites because sites deny framing; instead we try an anchor click and expose
 *   the one-tap quick-launch bar whenever manual confirmation is needed.
 */
export function planActionLaunch(
  url: string,
  openInNewTab: boolean,
  androidIntentUrl: string | undefined,
  ctx: ActionLaunchContext
): ActionLaunchPlan {
  const trimmedUrl = url.trim();
  if (!trimmedUrl) {
    return {
      mode: 'none',
      url: '',
      openInNewTab: false,
      launched: false,
      needsManualTap: false,
    };
  }

  const hasDirectTapGesture = !ctx.initiatedByVoice && ctx.hasUserGesture;
  const isNativeProtocol = /^(tel:|sms:|mailto:)/i.test(trimmedUrl);

  if (isNativeProtocol) {
    if (!hasDirectTapGesture) {
      return {
        mode: 'location_assign',
        url: trimmedUrl,
        openInNewTab: false,
        launched: true,
        needsManualTap: true,
      };
    }
    return {
      mode: 'anchor',
      url: trimmedUrl,
      openInNewTab: false,
      launched: true,
      needsManualTap: false,
    };
  }

  // Standalone (mobile OR desktop) voice/async command: navigate directly so popup blocker never swallows it,
  // unless an always-on-top Floating Side AI (Document PiP) window is active (navigating away would close it).
  if (
    !ctx.inIframe &&
    !hasDirectTapGesture &&
    !ctx.keepHostAlive &&
    /^https?:/i.test(trimmedUrl)
  ) {
    return {
      mode: 'location_assign',
      url: trimmedUrl,
      openInNewTab: false,
      launched: true,
      needsManualTap: false,
    };
  }

  const useAndroidIntent = Boolean(
    androidIntentUrl && ctx.onAndroid && !ctx.inIframe && hasDirectTapGesture
  );
  const finalUrl = useAndroidIntent ? (androidIntentUrl as string) : trimmedUrl;

  if (!/^(https?:|intent:)/i.test(finalUrl)) {
    return {
      mode: 'none',
      url: '',
      openInNewTab: false,
      launched: false,
      needsManualTap: false,
    };
  }

  const isIntentUrl = /^intent:/i.test(finalUrl);
  return {
    mode: 'anchor',
    url: finalUrl,
    openInNewTab: !isIntentUrl && openInNewTab,
    launched: hasDirectTapGesture,
    needsManualTap: ctx.initiatedByVoice || !hasDirectTapGesture,
  };
}

/**
 * Safely trigger an external URL, Android intent:// deep-link, or native protocol (`tel:`, `sms:`, `mailto:`)
 * without using window.open.
 */
export function triggerActionLink(
  url: string,
  openInNewTab: boolean,
  androidIntentUrl?: string,
  initiatedByVoice = false,
  keepHostAlive = false
): TriggerLaunchResult {
  if (typeof document === 'undefined' || !url) {
    return { launched: false, needsManualTap: false };
  }

  const userActivation =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { userActivation?: { isActive?: boolean } }).userActivation
      : undefined;

  const plan = planActionLaunch(url, openInNewTab, androidIntentUrl, {
    inIframe: isInsideIframe(),
    onAndroid: isAndroidBrowser(),
    hasUserGesture: Boolean(userActivation?.isActive),
    initiatedByVoice,
    keepHostAlive,
  });

  if (plan.mode === 'none') {
    return { launched: false, needsManualTap: false };
  }

  if (plan.mode === 'location_assign') {
    try {
      window.location.assign(plan.url);
      return { launched: plan.launched, needsManualTap: plan.needsManualTap };
    } catch {
      return { launched: false, needsManualTap: true };
    }
  }

  const anchor = document.createElement('a');
  anchor.href = plan.url;
  if (plan.openInNewTab) {
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
  }
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  return {
    launched: plan.launched,
    needsManualTap: plan.needsManualTap,
  };
}

