import type { VoiceLanguage } from '../types/chat';

export const APK_FILE_NAME = 'MR-SOLANKI-AI.apk';
export const APK_RELEASE_TAG = 'latest-apk';
export const APK_RELEASE_DOWNLOAD_URL =
  'https://github.com/MRSOLANKI001/mr-solanki-ai/releases/download/latest-apk/MR-SOLANKI-AI.apk';
export const APK_RELEASES_PAGE_URL =
  'https://github.com/MRSOLANKI001/mr-solanki-ai/releases/tag/latest-apk';

export interface ApkInstallGuide {
  tabPwa: string;
  tabApk: string;
  headline: string;
  subline: string;
  downloadBtn: string;
  copyApkLinkBtn: string;
  copyGuideLinkBtn: string;
  copiedLabel: string;
  stepsTitle: string;
  steps: string[];
  securityNote: string;
  festivalNote: string;
  iosNote: string;
  openReleasesLabel: string;
}

export function buildApkSharePageUrl(origin: string): string {
  const cleaned = origin.replace(/\/+$/, '');
  return `${cleaned}/?apk=1`;
}

export function getApkInstallGuide(language: VoiceLanguage): ApkInstallGuide {
  if (language === 'gu-IN') {
    return {
      tabPwa: 'Home Screen App',
      tabApk: 'Android APK',
      headline: 'Floating Bubble Android APK',
      subline: 'YouTube, WhatsApp ke koi pan app ni upar AI bubble chalu rakho — badha Android phone ma free use kari shakay.',
      downloadBtn: 'Download MR-SOLANKI-AI.apk',
      copyApkLinkBtn: 'Copy APK Link',
      copyGuideLinkBtn: 'Copy Share Guide Link',
      copiedLabel: 'Link Copy Thai Gai!',
      stepsTitle: 'Install Karvani Saral Steps',
      steps: [
        'Upar "Download MR-SOLANKI-AI.apk" button par tap karine file download karo.',
        'Download thayeli file par tap karo. Jo phone puche "Install unknown apps", to Allow ON kari ne Install tap karo.',
        'Jo Play Protect warning batave to "More details → Install anyway" par tap karo (aa Play Store baharni direct APK che).',
        'App kholo ane "Allow & Start" par tap karine Microphone, Notifications, ane "Display over other apps" permission ON karo.',
        'Bas! Have floating AI bubble badhi apps ni upar dekhashe. Festival pramane logo ane theme automatically badlase!',
      ],
      securityNote:
        'Note: Default PIN 1234 che. Direct APK download link mate GitHub repository Public hovi jaruri che (nahitar owner file WhatsApp/Drive thi pan mokli shake che).',
      festivalNote:
        'Diwali, Navratri, Uttarayan, Holi, Christmas ane Tricolor icon APK ma built-in che.',
      iosNote: 'iPhone users mate "Home Screen App" tab no use karo (Android APK iPhone ma install nathi thati).',
      openReleasesLabel: 'Open GitHub Release Page',
    };
  }

  if (language === 'hi-IN') {
    return {
      tabPwa: 'Home Screen App',
      tabApk: 'Android APK',
      headline: 'Floating Bubble Android APK',
      subline: 'YouTube, WhatsApp या किसी भी ऐप के ऊपर AI बबल चालू रखें — सभी Android फ़ोन में इस्तेमाल करें।',
      downloadBtn: 'Download MR-SOLANKI-AI.apk',
      copyApkLinkBtn: 'APK लिंक कॉपी करें',
      copyGuideLinkBtn: 'शेयर गाइड लिंक कॉपी करें',
      copiedLabel: 'लिंक कॉपी हो गया!',
      stepsTitle: 'इंस्टॉल करने के आसान स्टेप्स',
      steps: [
        'ऊपर "Download MR-SOLANKI-AI.apk" बटन दबाकर APK फ़ाइल डाउनलोड करें।',
        'डाउनलोड हुई फ़ाइल पर टैप करें। अगर फ़ोन पूछे तो "Install unknown apps" को Allow करके Install दबाएँ।',
        'Play Protect चेतावनी आए तो "More details → Install anyway" पर टैप करें।',
        'ऐप खोलें और "Allow & Start" दबाकर Microphone, Notifications और "Display over other apps" की अनुमति दें।',
        'तैयार! फ़्लोटिंग AI बबल सभी ऐप्स के ऊपर दिखेगा और त्यौहार के अनुसार थीम व आइकन अपने-आप बदलेंगे।',
      ],
      securityNote:
        'नोट: डिफ़ॉल्ट PIN 1234 है। डायरेक्ट पब्लिक डाउनलोड लिंक के लिए GitHub रिपॉजिटरी Public होनी चाहिए।',
      festivalNote:
        'Diwali, Navratri, Uttarayan, Holi, Christmas और Tricolor आइकन APK में पहले से शामिल हैं।',
      iosNote: 'iPhone यूज़र "Home Screen App" टैब का उपयोग करें।',
      openReleasesLabel: 'GitHub Release पेज खोलें',
    };
  }

  return {
    tabPwa: 'Home Screen App',
    tabApk: 'Android APK',
    headline: 'Floating Bubble Android APK',
    subline: 'Keep a draggable AI bubble floating over YouTube, WhatsApp, and any app on Android.',
    downloadBtn: 'Download MR-SOLANKI-AI.apk',
    copyApkLinkBtn: 'Copy APK Link',
    copyGuideLinkBtn: 'Copy Share Guide Link',
    copiedLabel: 'Link Copied!',
    stepsTitle: 'How to Install (Step-by-Step)',
    steps: [
      'Tap "Download MR-SOLANKI-AI.apk" above to save the APK on your Android phone.',
      'Open the downloaded file. If prompted, enable "Install unknown apps" for your browser and tap Install.',
      'If Google Play Protect shows a prompt for direct apps, tap "More details → Install anyway".',
      'Open the app, tap "Allow & Start", then enable Microphone, Notifications, and "Display over other apps".',
      'Done! Your floating AI bubble now stays above every app, and festival themes & launcher icons switch automatically.',
    ],
    securityNote:
      'Note: Default PIN is 1234. Public direct downloads require the GitHub repo to be Public (or the owner can share the APK file directly via WhatsApp/Drive).',
    festivalNote:
      'Includes 7 built-in festival launcher icons (Default, Diwali, Navratri, Uttarayan, Holi, Christmas, Tricolor).',
    iosNote: 'On iPhone/iPad, use the "Home Screen App" tab instead.',
    openReleasesLabel: 'Open GitHub Release Page',
  };
}

export function buildApkWhatsAppShareText(
  appName: string,
  origin: string,
  language: VoiceLanguage = 'gu-IN'
): string {
  const guideUrl = buildApkSharePageUrl(origin);
  if (language === 'gu-IN') {
    return `${appName} — Android Floating Bubble APK download ane install guide:\n${guideUrl}\n\nDirect APK: ${APK_RELEASE_DOWNLOAD_URL}\nDefault PIN: 1234`;
  }
  return `${appName} — Download Android Floating Bubble APK & install guide:\n${guideUrl}\n\nDirect APK: ${APK_RELEASE_DOWNLOAD_URL}\nDefault PIN: 1234`;
}
