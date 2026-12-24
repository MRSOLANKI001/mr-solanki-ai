import { execFile } from 'node:child_process';
import type { VoiceLanguage } from '../types/chat.ts';

export interface LiveSource {
  title: string;
  url: string;
  source?: string;
}

export interface LiveContextResult {
  contextText: string;
  sources: LiveSource[];
  usedLiveLookup: boolean;
  categories: string[];
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    });
}

export function stripHtmlTags(input: string): string {
  return decodeHtmlEntities(input)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getLiveTimeContext(now: Date = new Date()): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    return `Current Live Date & Time (India IST): ${formatter.format(now)}.`;
  } catch {
    return `Current Live Date & Time (UTC): ${now.toISOString()}.`;
  }
}

const WEATHER_KEYWORDS =
  /(?:weather|forecast|temperature|temp|rain|raining|humidity|wind|storm|climate|havaman|hava|varsad|varshad|garmi|thandi|mausam|mausum|barish|tapman|હવામાન|વરસાદ|તાપમાન|ગરમી|ઠંડી|मौसम|बारिश|तापमान|गर्मी|ठंड)/i;

const CURRENCY_KEYWORDS =
  /(?:dollar|usd|eur|euro|gbp|pound|aed|dirham|cad|aud|sar|riyal|jpy|yen|currency|exchange\s*rate|forex|rupee|inr|ডলার|ડોલર|રૂપિયા|કરન્સી|ડિરહામ|डॉलर|रुपया|करेंसी|एक्सचेंज)/i;

const CRYPTO_KEYWORDS =
  /(?:bitcoin|btc|ethereum|eth|solana|sol|dogecoin|doge|ripple|xrp|crypto|cryptocurrency|bnb|usdt|ક્રિપ્ટો|બિટકોઈન|बिटकॉइन|क्रिप्टो)/i;

const NEWS_KEYWORDS =
  /(?:news|headline|headlines|latest|breaking|today|current|happening|update|samachar|khabar|taaza|taja|aaj\s*na|aaj\s*ka|aaj\s*nu|aaje|live|score|cricket|ipl|match|wicket|series|election|result|movie|release|gold|silver|sonu|sona|chandi|petrol|diesel|cng|lpg|gas|stock|share|sensex|nifty|market|price|rate|bhav|kya\s*hua|su\s*thayu|સમાચાર|તાજા|લાઈવ|સ્કોર|ક્રિકેટ|સોનું|સોના|ચાંદી|પેટ્રોલ|ડીઝલ|ભાવ|રેટ|આજે|આજનું|અત્યારે|બજાર|શેર|समाचार|खबर|ताजा|लाइव|स्कोर|क्रिकेट|सोना|चांदी|पेट्रोल|डीजल|भाव|रेट|आज|अभी|बाजार|शेयर)/i;

const TIME_DATE_KEYWORDS =
  /(?:what\s+time|current\s+time|time\s+now|today'?s?\s+date|what\s+date|what\s+day|which\s+day|ketla\s+vagya|samay|tarikh|date\s+su|aaje\s+su\s+var|kya\s+samay|कितने\s+बजे|समय|तारीख|કેટલા\s+વાગ્યા|સમય|તારીખ|કયો\s+વાર)/i;

const GENERAL_LIVE_TRIGGERS =
  /(?:2025|2026|2027|now|right\s+now|currently|this\s+week|this\s+month|this\s+year|yesterday|tomorrow|latest|recent|new|who\s+is|who\s+won|when\s+is|how\s+much|best|top\s+\d+|near|train|flight|status|panchang|tithi|festival|holiday|aaj|kal|kaale|atyare|atyaare|haju|kon\s+che|ketla|ketlu|ketli|kya\s+che|ક્યારે|કોણ|કેટલું|કેટલા|કેટલી|ક્યાં|ક્યારે\s+છે|कौन|कब|कितना|कितने|कहाँ|क्या\s+है)/i;

export function detectLiveCategories(message: string): string[] {
  const categories = new Set<string>();
  const trimmed = message.trim();
  if (!trimmed) return [];

  if (TIME_DATE_KEYWORDS.test(trimmed)) categories.add('time');
  if (WEATHER_KEYWORDS.test(trimmed)) categories.add('weather');
  if (CURRENCY_KEYWORDS.test(trimmed)) categories.add('currency');
  if (CRYPTO_KEYWORDS.test(trimmed)) categories.add('crypto');
  if (NEWS_KEYWORDS.test(trimmed)) {
    categories.add('news');
    categories.add('web');
  }

  // Broad fallback: any informational question gets live web context so the AI never says
  // "I don't have live data" or "go check Google".
  if (
    categories.size === 0 &&
    (GENERAL_LIVE_TRIGGERS.test(trimmed) || trimmed.includes('?') || trimmed.split(/\s+/).length >= 3)
  ) {
    categories.add('web');
  }

  return Array.from(categories);
}

const KNOWN_CITIES: ReadonlyArray<{ match: RegExp; city: string }> = [
  { match: /(?:ahmedabad|amdavad|અમદાવાદ|अहमदाबाद)/i, city: 'Ahmedabad' },
  { match: /(?:surat|સુરત|सूरत)/i, city: 'Surat' },
  { match: /(?:rajkot|રાજકોટ|राजकोट)/i, city: 'Rajkot' },
  { match: /(?:vadodara|baroda|વડોદરા|બરોડા|वडोदरा)/i, city: 'Vadodara' },
  { match: /(?:gandhinagar|ગાંધીનગર|गांधीनगर)/i, city: 'Gandhinagar' },
  { match: /(?:bhavnagar|ભાવનગર|भावनगर)/i, city: 'Bhavnagar' },
  { match: /(?:jamnagar|જામનગર|जामनगर)/i, city: 'Jamnagar' },
  { match: /(?:junagadh|જૂનાગઢ|जुनागढ़|जूनागढ़)/i, city: 'Junagadh' },
  { match: /(?:anand|આણંદ|आणंद)/i, city: 'Anand' },
  { match: /(?:nadiad|નડિયાદ)/i, city: 'Nadiad' },
  { match: /(?:mehsana|મહેસાણા)/i, city: 'Mehsana' },
  { match: /(?:bhuj|kutch|ભુજ|કચ્છ)/i, city: 'Bhuj' },
  { match: /(?:morbi|મોરબી)/i, city: 'Morbi' },
  { match: /(?:vapi|વાપી)/i, city: 'Vapi' },
  { match: /(?:navsari|નવસારી)/i, city: 'Navsari' },
  { match: /(?:bharuch|ભરૂચ)/i, city: 'Bharuch' },
  { match: /(?:porbandar|પોરબંદર)/i, city: 'Porbandar' },
  { match: /(?:mumbai|bombay|મુંબઈ|मुंबई)/i, city: 'Mumbai' },
  { match: /(?:delhi|new\s*delhi|દિલ્હી|दिल्ली)/i, city: 'New Delhi' },
  { match: /(?:pune|પૂણે|पुणे)/i, city: 'Pune' },
  { match: /(?:jaipur|જયપુર|जयपुर)/i, city: 'Jaipur' },
  { match: /(?:bengaluru|bangalore|બેંગ્લોર|बेंगलुरु)/i, city: 'Bengaluru' },
  { match: /(?:hyderabad|હૈદરાબાદ|हैदराबाद)/i, city: 'Hyderabad' },
  { match: /(?:kolkata|કોલકાતા|कोलकाता)/i, city: 'Kolkata' },
  { match: /(?:chennai|ચેન્નઈ|चेन्नई)/i, city: 'Chennai' },
  { match: /(?:dubai|દુબઈ|दुबई)/i, city: 'Dubai' },
  { match: /(?:london|લંડન|लंदन)/i, city: 'London' },
  { match: /(?:new\s*york|ન્યુ\s*યોર્ક)/i, city: 'New York' },
  { match: /(?:gujarat|ગુજરાત|गुजरात)/i, city: 'Ahmedabad' },
  { match: /(?:india|bharat|ભારત|भारत)/i, city: 'New Delhi' },
];

export function extractWeatherCity(message: string): string {
  for (const entry of KNOWN_CITIES) {
    if (entry.match.test(message)) {
      return entry.city;
    }
  }
  const EnglishInMatch = message.match(
    /(?:weather|temperature|temp|forecast|rain)\s+(?:in|of|at|for)\s+([a-zA-Z\s]{2,24})/i
  );
  if (EnglishInMatch) {
    const cleaned = EnglishInMatch[1]
      .replace(/\b(today|tomorrow|now|right|please|what|is|like)\b/gi, '')
      .trim();
    if (cleaned.length >= 2) return cleaned;
  }
  return 'Ahmedabad';
}

const WMO_WEATHER_LABELS: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Foggy',
  48: 'Rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  71: 'Light snow',
  73: 'Moderate snow',
  75: 'Heavy snow',
  80: 'Light rain showers',
  81: 'Moderate rain showers',
  82: 'Heavy rain showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with hail',
  99: 'Severe thunderstorm with hail',
};

export function parseDuckDuckGoLiteHtml(html: string, maxResults = 6): Array<{
  title: string;
  snippet: string;
  url: string;
}> {
  const results: Array<{ title: string; snippet: string; url: string }> = [];
  const compact = html.replace(/\r?\n/g, ' ');

  const anchorRegex = /<a\s+([^>]*class=['"]result-link['"][^>]*)>([\s\S]*?)<\/a>/gi;
  const snippetRegex = /<td[^>]*class=['"]result-snippet['"][^>]*>([\s\S]*?)<\/td>/gi;

  const links: Array<{ url: string; title: string }> = [];
  let linkMatch: RegExpExecArray | null;
  while ((linkMatch = anchorRegex.exec(compact)) !== null && links.length < maxResults + 4) {
    const attrs = linkMatch[1];
    const hrefMatch = attrs.match(/href=['"]([^'"]+)['"]/i);
    if (!hrefMatch) continue;
    let rawUrl = decodeHtmlEntities(hrefMatch[1]).trim();
    // Unwrap DuckDuckGo redirect URLs if present
    const uddgMatch = rawUrl.match(/[?&]uddg=([^&]+)/);
    if (uddgMatch) {
      try {
        rawUrl = decodeURIComponent(uddgMatch[1]);
      } catch {
        // Keep raw URL
      }
    }
    const title = stripHtmlTags(linkMatch[2]);
    if (rawUrl.startsWith('http') && title) {
      links.push({ url: rawUrl, title });
    }
  }

  const snippets: string[] = [];
  let snipMatch: RegExpExecArray | null;
  while ((snipMatch = snippetRegex.exec(compact)) !== null && snippets.length < maxResults + 4) {
    snippets.push(stripHtmlTags(snipMatch[1]));
  }

  const count = Math.min(links.length, maxResults);
  for (let i = 0; i < count; i++) {
    results.push({
      title: links[i].title,
      url: links[i].url,
      snippet: snippets[i] ?? '',
    });
  }

  return results;
}

export function parseGoogleNewsRss(xml: string, maxItems = 6): Array<{
  title: string;
  url: string;
  source?: string;
  pubDate?: string;
}> {
  const items: Array<{ title: string; url: string; source?: string; pubDate?: string }> = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null;

  while ((match = itemRegex.exec(xml)) !== null && items.length < maxItems) {
    const block = match[1];
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
    const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/i);
    const pubMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
    const sourceMatch = block.match(/<source[^>]*>([\s\S]*?)<\/source>/i);

    const title = titleMatch ? stripHtmlTags(titleMatch[1]) : '';
    const url = linkMatch ? decodeHtmlEntities(linkMatch[1]).trim() : '';
    const pubDate = pubMatch ? stripHtmlTags(pubMatch[1]) : undefined;
    const source = sourceMatch ? stripHtmlTags(sourceMatch[1]) : undefined;

    if (title && url.startsWith('http')) {
      items.push({ title, url, source, pubDate });
    }
  }

  return items;
}

export function buildSearchQuery(message: string): string {
  // Translate common Romanized Gujarati / Hindi live terms to sharp English search keywords
  // and strip filler postpositions so live web/news search returns exact numeric results.
  const replaced = message
    .replace(/\b(aaj\s*nu|aaj\s*no|aaj\s*ni|aaj\s*na|aaj\s*ka|aaj\s*ki|aaje)\b/gi, 'today')
    .replace(/\b(sonu|sona|સોનું|સોના|सोना)\b/gi, '24k gold')
    .replace(/\b(chandi|ચાંદી|चांदी)\b/gi, 'silver')
    .replace(/\b(bhav|bhaav|ભાવ|भाव)\b/gi, 'rate today')
    .replace(/\b(petrol|પેટ્રોલ|पेट्रोल)\b/gi, 'petrol price today')
    .replace(/\b(diesel|ડીઝલ|डीजल)\b/gi, 'diesel price today')
    .replace(/\b(samachar|સમાચાર|समाचार|khabar)\b/gi, 'latest news today')
    .replace(/\b(havaman|હવામાન|मौसम)\b/gi, 'weather today')
    .replace(/\b(su\s*che|shu\s*che|kevu\s*che|ketlu\s*che|ketla\s*che|ketli\s*che|kya\s*che|kya\s*hai|batao|apo|aapo|kaho|jane|janavo|che|chhe|hai|no|ni|nu|na|ma|ne|par|thi|se|mein|ka|ki|ke)\b/gi, ' ')
    .replace(/[?.,!|]+/g, ' ')
    .trim();

  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const word of replaced.split(/\s+/)) {
    const clean = word.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      tokens.push(clean);
    }
  }
  return tokens.join(' ') || message.trim();
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 4500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchLiveWeather(city: string): Promise<{ text: string; source: LiveSource } | null> {
  try {
    const geoRes = await fetchWithTimeout(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`,
      {},
      3800
    );
    if (!geoRes.ok) return null;
    const geoData = (await geoRes.json()) as {
      results?: Array<{
        name: string;
        admin1?: string;
        country?: string;
        latitude: number;
        longitude: number;
      }>;
    };
    const place = geoData.results?.[0];
    if (!place) return null;

    const wxRes = await fetchWithTimeout(
      `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=3&timezone=Asia/Kolkata`,
      {},
      4000
    );
    if (!wxRes.ok) return null;
    const wx = (await wxRes.json()) as {
      current?: {
        temperature_2m?: number;
        apparent_temperature?: number;
        relative_humidity_2m?: number;
        precipitation?: number;
        weather_code?: number;
        wind_speed_10m?: number;
      };
      daily?: {
        time?: string[];
        weather_code?: number[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_probability_max?: number[];
      };
    };
    const c = wx.current;
    if (!c) return null;
    const cond = WMO_WEATHER_LABELS[c.weather_code ?? -1] ?? 'Mixed conditions';
    const label = [place.name, place.admin1, place.country].filter(Boolean).join(', ');
    const forecastLines: string[] = [];
    if (wx.daily?.time) {
      for (let i = 0; i < Math.min(3, wx.daily.time.length); i++) {
        const dCond = WMO_WEATHER_LABELS[wx.daily.weather_code?.[i] ?? -1] ?? 'Normal';
        forecastLines.push(
          `${wx.daily.time[i]}: ${wx.daily.temperature_2m_min?.[i]}°C–${wx.daily.temperature_2m_max?.[i]}°C, ${dCond}, rain chance ${wx.daily.precipitation_probability_max?.[i] ?? 0}%`
        );
      }
    }

    return {
      text: [
        `LIVE WEATHER (${label}): ${c.temperature_2m}°C (feels like ${c.apparent_temperature}°C), ${cond}, Humidity ${c.relative_humidity_2m}%, Wind ${c.wind_speed_10m} km/h, Precipitation ${c.precipitation ?? 0} mm.`,
        forecastLines.length > 0 ? `3-Day Forecast: ${forecastLines.join(' | ')}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
      source: {
        title: `Live Weather: ${place.name}`,
        url: `https://open-meteo.com/`,
        source: 'Open-Meteo',
      },
    };
  } catch {
    return null;
  }
}

async function fetchLiveCurrencyRates(): Promise<{ text: string; source: LiveSource } | null> {
  try {
    const res = await fetchWithTimeout('https://open.er-api.com/v6/latest/USD', {}, 4000);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      result?: string;
      time_last_update_utc?: string;
      rates?: Record<string, number>;
    };
    const r = data.rates;
    if (!r || !r.INR) return null;

    const toInr = (code: string) => {
      const rate = r[code];
      return rate ? (r.INR / rate).toFixed(2) : null;
    };

    const lines = [
      `1 USD = ₹${r.INR.toFixed(2)} INR`,
      toInr('EUR') ? `1 EUR = ₹${toInr('EUR')} INR` : '',
      toInr('GBP') ? `1 GBP = ₹${toInr('GBP')} INR` : '',
      toInr('AED') ? `1 AED = ₹${toInr('AED')} INR` : '',
      toInr('SAR') ? `1 SAR = ₹${toInr('SAR')} INR` : '',
      toInr('CAD') ? `1 CAD = ₹${toInr('CAD')} INR` : '',
      toInr('AUD') ? `1 AUD = ₹${toInr('AUD')} INR` : '',
      toInr('JPY') ? `1 JPY = ₹${toInr('JPY')} INR` : '',
    ].filter(Boolean);

    return {
      text: `LIVE CURRENCY RATES (updated ${data.time_last_update_utc ?? 'live'}): ${lines.join(' | ')}`,
      source: {
        title: 'Live Exchange Rates (USD/INR)',
        url: 'https://www.exchangerate-api.com',
        source: 'ExchangeRate-API',
      },
    };
  } catch {
    return null;
  }
}

async function fetchLiveCryptoPrices(): Promise<{ text: string; source: LiveSource } | null> {
  try {
    const res = await fetchWithTimeout(
      'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,ripple,dogecoin,binancecoin&vs_currencies=inr,usd&include_24hr_change=true',
      {},
      4000
    );
    if (!res.ok) return null;
    const data = (await res.json()) as Record<
      string,
      { inr?: number; usd?: number; inr_24h_change?: number }
    >;

    const format = (id: string, symbol: string) => {
      const entry = data[id];
      if (!entry?.inr || !entry?.usd) return '';
      const chg = typeof entry.inr_24h_change === 'number'
        ? `${entry.inr_24h_change >= 0 ? '+' : ''}${entry.inr_24h_change.toFixed(2)}%`
        : '';
      return `${symbol}: ₹${Math.round(entry.inr).toLocaleString('en-IN')} ($${entry.usd.toLocaleString('en-US')}${chg ? `, 24h ${chg}` : ''})`;
    };

    const lines = [
      format('bitcoin', 'BTC'),
      format('ethereum', 'ETH'),
      format('solana', 'SOL'),
      format('binancecoin', 'BNB'),
      format('ripple', 'XRP'),
      format('dogecoin', 'DOGE'),
    ].filter(Boolean);

    if (lines.length === 0) return null;
    return {
      text: `LIVE CRYPTO PRICES: ${lines.join(' | ')}`,
      source: {
        title: 'Live Crypto Prices (INR & USD)',
        url: 'https://www.coingecko.com',
        source: 'CoinGecko',
      },
    };
  } catch {
    return null;
  }
}

async function fetchLiveNews(query: string, language: VoiceLanguage): Promise<{
  text: string;
  sources: LiveSource[];
} | null> {
  try {
    const searchQ = buildSearchQuery(query);
    const isExactRateOrScore =
      /(?:gold|silver|sonu|sona|chandi|petrol|diesel|cng|rate|price|bhav|score|cricket|ipl|match|sensex|nifty|stock|share|સોનું|સોના|ચાંદી|પેટ્રોલ|ભાવ|સ્કોર|ક્રિકેટ)/i.test(
        query
      );
    const hl =
      isExactRateOrScore || language === 'en-US'
        ? 'en-IN'
        : language === 'gu-IN'
          ? 'gu'
          : 'hi';
    const ceid = hl === 'gu' ? 'IN:gu' : hl === 'hi' ? 'IN:hi' : 'IN:en';
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(searchQ)}&hl=${hl}&gl=IN&ceid=${ceid}`;
    const res = await fetchWithTimeout(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, 4500);
    if (!res.ok) return null;
    const xml = await res.text();
    let items = parseGoogleNewsRss(xml, 8);

    // If Gujarati/Hindi RSS returns empty, fall back to Indian English live news RSS
    if (items.length === 0 && hl !== 'en-IN') {
      const enRes = await fetchWithTimeout(
        `https://news.google.com/rss/search?q=${encodeURIComponent(searchQ)}&hl=en-IN&gl=IN&ceid=IN:en`,
        { headers: { 'User-Agent': 'Mozilla/5.0' } },
        4500
      );
      if (enRes.ok) {
        items = parseGoogleNewsRss(await enRes.text(), 8);
      }
    }

    if (items.length === 0) return null;
    // Sort newest first by publication date so today's figures always appear at the top
    items.sort((a, b) => {
      const ta = a.pubDate ? Date.parse(a.pubDate) : 0;
      const tb = b.pubDate ? Date.parse(b.pubDate) : 0;
      return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
    });
    const top = items.slice(0, 6);
    const lines = top.map(
      (item, idx) =>
        `${idx + 1}. ${item.title}${item.source ? ` [${item.source}]` : ''}${item.pubDate ? ` (${item.pubDate})` : ''}`
    );
    return {
      text: `LIVE NEWS HEADLINES (sorted newest first):\n${lines.join('\n')}`,
      sources: top.slice(0, 4).map((i) => ({
        title: i.title.length > 62 ? `${i.title.slice(0, 59)}...` : i.title,
        url: i.url,
        source: i.source || 'Google News',
      })),
    };
  } catch {
    return null;
  }
}

function fetchDdgViaCurl(query: string, timeoutSec = 5): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      'curl',
      [
        '-sS',
        '-m',
        String(timeoutSec),
        '-A',
        'Mozilla/5.0 (Linux; Android 14)',
        '--data-urlencode',
        `q=${query}`,
        'https://lite.duckduckgo.com/lite/',
      ],
      { maxBuffer: 2 * 1024 * 1024, timeout: (timeoutSec + 1) * 1000 },
      (err, stdout) => {
        if (err || !stdout) {
          reject(err ?? new Error('Empty web search response'));
        } else {
          resolve(stdout);
        }
      }
    );
  });
}

async function fetchLiveWebResults(query: string): Promise<{
  text: string;
  sources: LiveSource[];
} | null> {
  try {
    const searchQ = buildSearchQuery(query);
    let html = '';
    try {
      const res = await fetchWithTimeout(
        'https://lite.duckduckgo.com/lite/',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36',
          },
          body: new URLSearchParams({ q: searchQ }).toString(),
        },
        3500
      );
      if (res.ok) {
        html = await res.text();
      }
    } catch {
      // Fall through to curl
    }

    if (!html.includes('result-link')) {
      html = await fetchDdgViaCurl(searchQ, 5);
    }

    const parsed = parseDuckDuckGoLiteHtml(html, 6);
    if (parsed.length === 0) return null;

    const lines = parsed.map(
      (r, idx) => `${idx + 1}. ${r.title}: ${r.snippet}`
    );
    return {
      text: `LIVE WEB RESULTS:\n${lines.join('\n')}`,
      sources: parsed.slice(0, 4).map((r) => {
        let host = 'Web';
        try {
          host = new URL(r.url).hostname.replace(/^www\./, '');
        } catch {
          // Keep default
        }
        return {
          title: r.title.length > 62 ? `${r.title.slice(0, 59)}...` : r.title,
          url: r.url,
          source: host,
        };
      }),
    };
  } catch {
    return null;
  }
}

export async function gatherLiveContext(
  message: string,
  language: VoiceLanguage
): Promise<LiveContextResult> {
  const categories = detectLiveCategories(message);
  const timeContext = getLiveTimeContext();

  if (categories.length === 0 || (categories.length === 1 && categories[0] === 'time')) {
    return {
      contextText: timeContext,
      sources: [],
      usedLiveLookup: categories.includes('time'),
      categories,
    };
  }

  const tasks: Array<Promise<{ text: string; sources: LiveSource[] } | null>> = [];

  if (categories.includes('weather')) {
    const city = extractWeatherCity(message);
    tasks.push(
      fetchLiveWeather(city).then((res) =>
        res ? { text: res.text, sources: [res.source] } : null
      )
    );
  }
  if (categories.includes('currency')) {
    tasks.push(
      fetchLiveCurrencyRates().then((res) =>
        res ? { text: res.text, sources: [res.source] } : null
      )
    );
  }
  if (categories.includes('crypto')) {
    tasks.push(
      fetchLiveCryptoPrices().then((res) =>
        res ? { text: res.text, sources: [res.source] } : null
      )
    );
  }
  if (categories.includes('web')) {
    tasks.push(fetchLiveWebResults(message));
  }
  if (categories.includes('news')) {
    tasks.push(fetchLiveNews(message, language));
  }

  const settled = await Promise.allSettled(tasks);
  const blocks: string[] = [timeContext];
  const sourceMap = new Map<string, LiveSource>();

  for (const item of settled) {
    if (item.status === 'fulfilled' && item.value) {
      blocks.push(item.value.text);
      for (const src of item.value.sources) {
        if (src.url && !sourceMap.has(src.url) && sourceMap.size < 4) {
          sourceMap.set(src.url, src);
        }
      }
    }
  }

  const sources = Array.from(sourceMap.values());
  return {
    contextText: blocks.join('\n\n'),
    sources,
    usedLiveLookup: blocks.length > 1,
    categories,
  };
}
