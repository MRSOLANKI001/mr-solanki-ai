export type FestivalThemeId =
  | 'default'
  | 'diwali'
  | 'navratri'
  | 'uttarayan'
  | 'holi'
  | 'janmashtami'
  | 'ganesh'
  | 'rakhi'
  | 'eid'
  | 'independence'
  | 'republic'
  | 'christmas'
  | 'newyear';

export type FestivalMode = 'auto' | FestivalThemeId;

export interface FestivalTheme {
  id: FestivalThemeId;
  name: string;
  greeting: {
    en: string;
    gu: string;
    hi: string;
  };
  bg: string;
  surface: string;
  accent: string;
  accentLight: string;
  accentDeep: string;
  glowRgba: string;
  badgeIcon: 'shield' | 'diya' | 'spark' | 'kite' | 'lotus' | 'moon' | 'star' | 'tricolor';
  badgeLabel: string;
  androidAliasName:
    | 'DefaultAlias'
    | 'DiwaliAlias'
    | 'NavratriAlias'
    | 'UttarayanAlias'
    | 'HoliAlias'
    | 'ChristmasAlias'
    | 'TricolorAlias';
}

export const FESTIVAL_THEMES: Record<FestivalThemeId, FestivalTheme> = {
  default: {
    id: 'default',
    name: 'Classic Navy & Gold',
    greeting: { en: '', gu: '', hi: '' },
    bg: '#060D1F',
    surface: '#0B152C',
    accent: '#D4AF37',
    accentLight: '#F4DE96',
    accentDeep: '#B38F24',
    glowRgba: 'rgba(212, 175, 55, 0.22)',
    badgeIcon: 'shield',
    badgeLabel: '',
    androidAliasName: 'DefaultAlias',
  },
  diwali: {
    id: 'diwali',
    name: 'Diwali & Nutan Varsh',
    greeting: {
      en: 'Happy Diwali & Prosperous New Year',
      gu: 'શુભ દિવાળી અને સાલ મુબારક',
      hi: 'शुभ दीपावली एवं नव वर्ष की शुभकामनाएँ',
    },
    bg: '#14080E',
    surface: '#24101B',
    accent: '#F59E0B',
    accentLight: '#FDE68A',
    accentDeep: '#D97706',
    glowRgba: 'rgba(245, 158, 11, 0.34)',
    badgeIcon: 'diya',
    badgeLabel: 'Diwali',
    androidAliasName: 'DiwaliAlias',
  },
  navratri: {
    id: 'navratri',
    name: 'Navratri & Garba',
    greeting: {
      en: 'Happy Navratri',
      gu: 'જય માતાજી · શુભ નવરાત્રી',
      hi: 'शुभ नवरात्रि',
    },
    bg: '#16091B',
    surface: '#261030',
    accent: '#F43F5E',
    accentLight: '#FDE047',
    accentDeep: '#BE123C',
    glowRgba: 'rgba(244, 63, 94, 0.32)',
    badgeIcon: 'lotus',
    badgeLabel: 'Navratri',
    androidAliasName: 'NavratriAlias',
  },
  uttarayan: {
    id: 'uttarayan',
    name: 'Uttarayan / Makar Sankranti',
    greeting: {
      en: 'Happy Makar Sankranti & Uttarayan',
      gu: 'હેપ્પી ઉત્તરાયણ · મકરસંક્રાંતિની શુભેચ્છા',
      hi: 'मकर संक्रांति की शुभकामनाएँ',
    },
    bg: '#061427',
    surface: '#0C2442',
    accent: '#FB923C',
    accentLight: '#FDE68A',
    accentDeep: '#EA580C',
    glowRgba: 'rgba(251, 146, 60, 0.30)',
    badgeIcon: 'kite',
    badgeLabel: 'Uttarayan',
    androidAliasName: 'UttarayanAlias',
  },
  holi: {
    id: 'holi',
    name: 'Holi & Dhuleti',
    greeting: {
      en: 'Happy Holi — Festival of Colors',
      gu: 'હોળી અને ધૂળેટીની હાર્દિક શુભેચ્છા',
      hi: 'होली की हार्दिक शुभकामनाएँ',
    },
    bg: '#150B24',
    surface: '#23133A',
    accent: '#EC4899',
    accentLight: '#67E8F9',
    accentDeep: '#9333EA',
    glowRgba: 'rgba(236, 72, 153, 0.32)',
    badgeIcon: 'spark',
    badgeLabel: 'Holi',
    androidAliasName: 'HoliAlias',
  },
  janmashtami: {
    id: 'janmashtami',
    name: 'Janmashtami',
    greeting: {
      en: 'Happy Janmashtami',
      gu: 'જય શ્રી કૃષ્ણ · શુભ જન્માષ્ટમી',
      hi: 'शुभ कृष्ण जन्माष्टमी',
    },
    bg: '#041620',
    surface: '#092A38',
    accent: '#14B8A6',
    accentLight: '#FDE68A',
    accentDeep: '#0D9488',
    glowRgba: 'rgba(20, 184, 166, 0.32)',
    badgeIcon: 'spark',
    badgeLabel: 'Janmashtami',
    androidAliasName: 'UttarayanAlias',
  },
  ganesh: {
    id: 'ganesh',
    name: 'Ganesh Chaturthi',
    greeting: {
      en: 'Happy Ganesh Chaturthi',
      gu: 'ગણપતિ બાપ્પા મોરયા',
      hi: 'गणपति बप्पा मोरया · गणेश चतुर्थी',
    },
    bg: '#1A0B0A',
    surface: '#2C1411',
    accent: '#F97316',
    accentLight: '#FED7AA',
    accentDeep: '#EA580C',
    glowRgba: 'rgba(249, 115, 22, 0.32)',
    badgeIcon: 'diya',
    badgeLabel: 'Ganeshotsav',
    androidAliasName: 'DiwaliAlias',
  },
  rakhi: {
    id: 'rakhi',
    name: 'Raksha Bandhan',
    greeting: {
      en: 'Happy Raksha Bandhan',
      gu: 'રક્ષાબંધનની હાર્દિક શુભેચ્છા',
      hi: 'रक्षाबंधन की हार्दिक शुभकामनाएँ',
    },
    bg: '#170B18',
    surface: '#29142B',
    accent: '#E879F9',
    accentLight: '#FDE68A',
    accentDeep: '#C026D3',
    glowRgba: 'rgba(232, 121, 249, 0.28)',
    badgeIcon: 'lotus',
    badgeLabel: 'Rakhi',
    androidAliasName: 'NavratriAlias',
  },
  eid: {
    id: 'eid',
    name: 'Eid Mubarak',
    greeting: {
      en: 'Eid Mubarak',
      gu: 'ઈદ મુબારક',
      hi: 'ईद मुबारक',
    },
    bg: '#041A14',
    surface: '#0A2B22',
    accent: '#10B981',
    accentLight: '#FDE68A',
    accentDeep: '#059669',
    glowRgba: 'rgba(16, 185, 129, 0.30)',
    badgeIcon: 'moon',
    badgeLabel: 'Eid',
    androidAliasName: 'DefaultAlias',
  },
  independence: {
    id: 'independence',
    name: 'Independence Day',
    greeting: {
      en: 'Happy Independence Day',
      gu: 'સ્વતંત્રતા દિવસની શુભેચ્છા · જય હિંદ',
      hi: 'स्वतंत्रता दिवस की शुभकामनाएँ · जय हिंद',
    },
    bg: '#08141E',
    surface: '#102436',
    accent: '#FF9933',
    accentLight: '#E2E8F0',
    accentDeep: '#138808',
    glowRgba: 'rgba(255, 153, 51, 0.30)',
    badgeIcon: 'tricolor',
    badgeLabel: '15 Aug',
    androidAliasName: 'TricolorAlias',
  },
  republic: {
    id: 'republic',
    name: 'Republic Day',
    greeting: {
      en: 'Happy Republic Day',
      gu: 'પ્રજાસત્તાક દિવસની શુભેચ્છા · જય હિંદ',
      hi: 'गणतंत्र दिवस की शुभकामनाएँ · जय हिंद',
    },
    bg: '#08141E',
    surface: '#102436',
    accent: '#FF9933',
    accentLight: '#E2E8F0',
    accentDeep: '#138808',
    glowRgba: 'rgba(255, 153, 51, 0.30)',
    badgeIcon: 'tricolor',
    badgeLabel: '26 Jan',
    androidAliasName: 'TricolorAlias',
  },
  christmas: {
    id: 'christmas',
    name: 'Christmas & Winter Glow',
    greeting: {
      en: 'Merry Christmas & Warm Wishes',
      gu: 'મેરી ક્રિસમસ અને હાર્દિક શુભેચ્છાઓ',
      hi: 'मेरी क्रिसमस की शुभकामनाएँ',
    },
    bg: '#071612',
    surface: '#0F2922',
    accent: '#EF4444',
    accentLight: '#FDE68A',
    accentDeep: '#15803D',
    glowRgba: 'rgba(239, 68, 68, 0.30)',
    badgeIcon: 'star',
    badgeLabel: 'Christmas',
    androidAliasName: 'ChristmasAlias',
  },
  newyear: {
    id: 'newyear',
    name: 'Happy New Year',
    greeting: {
      en: 'Happy New Year',
      gu: 'નવા વર્ષની હાર્દિક શુભેચ્છા',
      hi: 'नव वर्ष की हार्दिक शुभकामनाएँ',
    },
    bg: '#0A0B24',
    surface: '#15183F',
    accent: '#FACC15',
    accentLight: '#FEF08A',
    accentDeep: '#A855F7',
    glowRgba: 'rgba(250, 204, 21, 0.32)',
    badgeIcon: 'spark',
    badgeLabel: 'New Year',
    androidAliasName: 'DiwaliAlias',
  },
};

export const FESTIVAL_PICKER_OPTIONS: readonly FestivalThemeId[] = [
  'default',
  'diwali',
  'navratri',
  'uttarayan',
  'holi',
  'janmashtami',
  'ganesh',
  'eid',
  'independence',
  'republic',
  'christmas',
  'newyear',
];

interface DateRange {
  id: FestivalThemeId;
  start: string; // YYYY-MM-DD
  end: string; // YYYY-MM-DD inclusive
}

// Accurate lunar Indian festival date windows (2025–2028)
const LUNAR_FESTIVAL_WINDOWS: readonly DateRange[] = [
  // 2025
  { id: 'holi', start: '2025-03-13', end: '2025-03-15' },
  { id: 'eid', start: '2025-03-30', end: '2025-04-01' },
  { id: 'rakhi', start: '2025-08-08', end: '2025-08-10' },
  { id: 'janmashtami', start: '2025-08-15', end: '2025-08-17' },
  { id: 'ganesh', start: '2025-08-26', end: '2025-09-06' },
  { id: 'navratri', start: '2025-09-21', end: '2025-10-02' },
  { id: 'diwali', start: '2025-10-18', end: '2025-10-24' },
  // 2026
  { id: 'holi', start: '2026-03-03', end: '2026-03-05' },
  { id: 'eid', start: '2026-03-19', end: '2026-03-21' },
  { id: 'rakhi', start: '2026-08-27', end: '2026-08-29' },
  { id: 'janmashtami', start: '2026-09-03', end: '2026-09-05' },
  { id: 'ganesh', start: '2026-09-13', end: '2026-09-24' },
  { id: 'navratri', start: '2026-10-10', end: '2026-10-20' },
  { id: 'diwali', start: '2026-11-06', end: '2026-11-12' },
  // 2027
  { id: 'eid', start: '2027-03-09', end: '2027-03-11' },
  { id: 'holi', start: '2027-03-21', end: '2027-03-23' },
  { id: 'rakhi', start: '2027-08-16', end: '2027-08-18' },
  { id: 'janmashtami', start: '2027-08-24', end: '2027-08-26' },
  { id: 'ganesh', start: '2027-09-03', end: '2027-09-14' },
  { id: 'navratri', start: '2027-09-29', end: '2027-10-09' },
  { id: 'diwali', start: '2027-10-27', end: '2027-11-02' },
  // 2028
  { id: 'eid', start: '2028-02-26', end: '2028-02-28' },
  { id: 'holi', start: '2028-03-10', end: '2028-03-12' },
  { id: 'rakhi', start: '2028-08-04', end: '2028-08-06' },
  { id: 'janmashtami', start: '2028-08-11', end: '2028-08-13' },
  { id: 'ganesh', start: '2028-08-22', end: '2028-09-02' },
  { id: 'navratri', start: '2028-09-18', end: '2028-09-28' },
  { id: 'diwali', start: '2028-10-15', end: '2028-10-21' },
];

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function detectActiveFestivalId(date: Date = new Date()): FestivalThemeId {
  const iso = toIsoDate(date);
  for (const win of LUNAR_FESTIVAL_WINDOWS) {
    if (iso >= win.start && iso <= win.end) {
      return win.id;
    }
  }

  const mmdd = iso.slice(5); // MM-DD
  if (mmdd >= '12-20' && mmdd <= '12-26') return 'christmas';
  if (mmdd >= '12-30' || mmdd <= '01-03') return 'newyear';
  if (mmdd >= '01-12' && mmdd <= '01-15') return 'uttarayan';
  if (mmdd >= '01-24' && mmdd <= '01-27') return 'republic';
  if (mmdd >= '08-13' && mmdd <= '08-16') return 'independence';

  return 'default';
}

export function resolveFestivalTheme(
  mode: FestivalMode | undefined,
  date: Date = new Date()
): FestivalTheme {
  const id: FestivalThemeId =
    mode && mode !== 'auto' && mode in FESTIVAL_THEMES
      ? mode
      : detectActiveFestivalId(date);
  return FESTIVAL_THEMES[id];
}

export function buildFestivalFaviconDataUrl(theme: FestivalTheme): string {
  const centerShape =
    theme.badgeIcon === 'diya'
      ? `<path d="M22 40c0 6 4.5 9 10 9s10-3 10-9H22z" fill="${theme.accentLight}"/><path d="M32 22c4 5 5 8 5 11a5 5 0 1 1-10 0c0-3 1-6 5-11z" fill="${theme.accent}"/>`
      : theme.badgeIcon === 'kite'
        ? `<polygon points="32,16 46,32 32,46 18,32" fill="${theme.accent}" stroke="${theme.accentLight}" stroke-width="2"/><path d="M32 16v30M18 32h28" stroke="${theme.accentLight}" stroke-width="1.5"/>`
        : theme.badgeIcon === 'moon'
          ? `<path d="M39 20a13 13 0 1 0 7 22 10 10 0 1 1-7-22z" fill="${theme.accentLight}"/>`
          : theme.badgeIcon === 'star'
            ? `<polygon points="32,14 36.8,25.5 49,26.5 39.7,34.5 42.6,46.5 32,40 21.4,46.5 24.3,34.5 15,26.5 27.2,25.5" fill="${theme.accentLight}" stroke="${theme.accent}" stroke-width="2"/>`
            : theme.badgeIcon === 'tricolor'
              ? `<rect x="14" y="18" width="36" height="9" rx="2" fill="#FF9933"/><rect x="14" y="27.5" width="36" height="9" fill="#FFFFFF"/><circle cx="32" cy="32" r="3.4" fill="none" stroke="#1D4ED8" stroke-width="1.8"/><rect x="14" y="37" width="36" height="9" rx="2" fill="#138808"/>`
              : `<path d="M32 10L50 18V32C50 43.5 42 52 32 55C22 52 14 43.5 14 32V18L32 10Z" fill="none" stroke="${theme.accentLight}" stroke-width="3"/><text x="32" y="38" text-anchor="middle" font-size="18" font-weight="800" fill="${theme.accent}" font-family="Georgia,serif">S</text>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="${theme.bg}"/><rect x="3" y="3" width="58" height="58" rx="13" fill="${theme.surface}" stroke="${theme.accent}" stroke-width="3"/>${centerShape}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function applyFestivalThemeToDocument(theme: FestivalTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.festival = theme.id;
  root.style.setProperty('--fest-bg', theme.bg);
  root.style.setProperty('--fest-surface', theme.surface);
  root.style.setProperty('--fest-accent', theme.accent);
  root.style.setProperty('--fest-accent-light', theme.accentLight);
  root.style.setProperty('--fest-accent-deep', theme.accentDeep);
  root.style.setProperty('--fest-glow', theme.glowRgba);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme.bg);
  }

  let linkIcon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!linkIcon) {
    linkIcon = document.createElement('link');
    linkIcon.rel = 'icon';
    document.head.appendChild(linkIcon);
  }
  linkIcon.type = 'image/svg+xml';
  linkIcon.href = buildFestivalFaviconDataUrl(theme);
}
