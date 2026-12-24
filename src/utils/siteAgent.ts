import type { SiteFormField, SiteLink, SitePageData } from './siteReader.ts';

export interface SiteFormDraftField {
  name: string;
  label: string;
  value: string;
  type: string;
}

export interface SiteFormDraft {
  fields: SiteFormDraftField[];
  note: string;
  pageUrl: string;
}

export interface SiteHighlights {
  prices: string[];
  phones: string[];
  emails: string[];
  dates: string[];
  keyLines: string[];
}

const SENSITIVE_FIELD_RE =
  /(?:password|passwd|pwd|otp|pin|cvv|cvc|card|credit|debit|upi|bank|ifsc|account\s*no|aadhaar|aadhar|pan\s*no|ssn|secret|token|auth\s*code|passcode)/i;

const STRICT_LOCAL_DEVICE_ACTION_RE =
  /(?:\btimer\b|countdown|alarm|remind\s+me|\bschedule\b|lock\s+app|new\s+chat|open\s+setting|switch\s+language|open\s+whatsapp|send\s+whatsapp|call\s+\+?\d|dial\s+\+?\d|phone\s+call|send\s+sms|play\s+(?:song|music|video)|ટાઈમર|લોક|સેટિંગ|टाइमर|लॉक|सेटिंग)/i;

const SITE_REFERENCE_RE =
  /(?:https?:\/\/|www\.|\b[a-z0-9-]+\.(?:com|in|co\.in|org|net|gov\.in|edu|io|app|ai|news)\b|aa\s+(?:site|web|page|link)|this\s+(?:site|web|page|link)|open\s+(?:site|page|link)|search\s+(?:on|in|inside)|par\s+(?:search|kam|work)|click|form\s+(?:fill|bhar|draft)|summary|samachar|news|contact|price|bhav|rate|compare|extract|read|find|check|details|info|આ\s*(?:સાઈટ|વેબ|પેજ|લિંક)|इस\s*(?:साइट|वेब|पेज|लिंक))/i;

/**
 * Strictly removes sensitive fields (passwords, OTPs, PINs, cards, hidden/file inputs)
 * before returning any AI-prepared form draft to the user.
 */
export function sanitizeFormDraftFields(
  rawFields: Array<{ name?: unknown; label?: unknown; value?: unknown; type?: unknown }>,
  allowedPageFields?: SiteFormField[]
): SiteFormDraftField[] {
  const allowedByKey = new Map<string, SiteFormField>();
  if (allowedPageFields) {
    for (const f of allowedPageFields) {
      allowedByKey.set(f.name.trim().toLowerCase(), f);
      allowedByKey.set(f.label.trim().toLowerCase(), f);
    }
  }

  const out: SiteFormDraftField[] = [];
  const seen = new Set<string>();

  for (const item of rawFields) {
    if (out.length >= 12) break;
    const rawName = typeof item.name === 'string' ? item.name.trim() : '';
    const rawLabel = typeof item.label === 'string' ? item.label.trim() : '';
    const rawVal = typeof item.value === 'string' ? item.value.trim() : String(item.value ?? '').trim();
    const rawType = typeof item.type === 'string' ? item.type.trim().toLowerCase() : 'text';

    const name = (rawName || rawLabel).slice(0, 60);
    const label = (rawLabel || rawName).slice(0, 80);
    if (!name || !rawVal) continue;

    if (rawType === 'password' || rawType === 'hidden' || rawType === 'file') {
      continue;
    }
    if (SENSITIVE_FIELD_RE.test(name) || SENSITIVE_FIELD_RE.test(label)) {
      continue;
    }

    const matched =
      allowedByKey.get(name.toLowerCase()) || allowedByKey.get(label.toLowerCase());
    if (matched) {
      const mType = matched.type.toLowerCase();
      if (mType === 'password' || mType === 'hidden' || mType === 'file') continue;
      if (SENSITIVE_FIELD_RE.test(matched.name) || SENSITIVE_FIELD_RE.test(matched.label)) continue;
    }

    const key = (matched?.name || name).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    out.push({
      name: matched?.name || name,
      label: matched?.label || label,
      value: rawVal.slice(0, 240),
      type: matched?.type || (rawType || 'text'),
    });
  }

  return out;
}

/**
 * Extracts structured prices, contacts, dates, and high-signal lines from a parsed SitePageData
 * in linear time without nested backtracking regexes.
 */
export function extractStructuredHighlights(page: SitePageData): SiteHighlights {
  const text = (page.textContent || '').slice(0, 12000);

  const priceMatches =
    text.match(/(?:₹|Rs\.?\s?|INR\s?|\$|€|£)\s?\d[\d,]*(?:\.\d{1,2})?/gi) ?? [];
  const prices = Array.from(new Set(priceMatches.map((p) => p.trim()))).slice(0, 12);

  const dateMatches =
    text.match(
      /\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{2,4}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4})\b/gi
    ) ?? [];
  const dates = Array.from(new Set(dateMatches.map((d) => d.trim()))).slice(0, 8);

  const rawLines = text
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length >= 20 && line.length <= 240);

  const keyLines: string[] = [];
  const seenLines = new Set<string>();
  for (const line of rawLines) {
    const low = line.toLowerCase();
    if (seenLines.has(low)) continue;
    if (
      /(?:₹|rs\.?\s?\d|\$\d|phone|email|contact|price|fee|last date|deadline|breaking|news|result|apply|discount|offer|off\b|\d+%)/i.test(
        line
      )
    ) {
      seenLines.add(low);
      keyLines.push(line);
      if (keyLines.length >= 10) break;
    }
  }

  return {
    prices,
    phones: page.contacts.phones.slice(0, 8),
    emails: page.contacts.emails.slice(0, 8),
    dates,
    keyLines,
  };
}

/**
 * Matches a user/AI link text or URL against the page's discovered links.
 */
export function resolveLinkFromPage(links: SiteLink[], target: string): SiteLink | null {
  const clean = target.trim();
  if (!clean) return null;

  const lower = clean.toLowerCase();

  // 1. Exact URL match
  for (const link of links) {
    if (link.url.toLowerCase() === lower) return link;
  }

  // 2. Exact label match
  for (const link of links) {
    if (link.text.trim().toLowerCase() === lower) return link;
  }

  // 3. Substring / token overlap scoring
  const tokens = lower
    .split(/[^a-z0-9\u0A80-\u0AFF\u0900-\u097F]+/)
    .filter((t) => t.length >= 2);
  let best: SiteLink | null = null;
  let bestScore = 0;

  for (const link of links) {
    const hay = `${link.text} ${link.url}`.toLowerCase();
    let score = 0;
    if (hay.includes(lower)) score += 10;
    for (const tok of tokens) {
      if (link.text.toLowerCase().includes(tok)) score += 3;
      else if (link.url.toLowerCase().includes(tok)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = link;
    }
  }

  return bestScore >= 3 ? best : null;
}

/**
 * Builds a clean site-scoped web search query when a site has no HTML search form
 * or blocks direct scraping (e.g., Instagram, Amazon, Reddit, YouTube).
 */
export function buildDuckDuckGoSiteQuery(hostname: string, query: string): string {
  const cleanHost = hostname.trim().toLowerCase().replace(/^www\./, '');
  const cleanQuery = query.trim().slice(0, 140);
  if (!cleanHost) return cleanQuery;
  if (!cleanQuery) return `site:${cleanHost}`;
  return `site:${cleanHost} ${cleanQuery}`;
}

/**
 * Decides whether a chat message should execute via the autonomous multi-step
 * Website Work Agent (/api/site/agent) instead of plain text chat.
 */
export function shouldRouteToSiteAgent(
  message: string,
  activeSiteUrl?: string | null,
  hasExplicitUrl = false
): boolean {
  const trimmed = message.trim();
  if (!trimmed) return false;

  if (hasExplicitUrl) return true;
  if (!activeSiteUrl) return false;

  // Keep pure device actions like "set 2 min timer" or "call 9876543210" on normal chat tools
  if (STRICT_LOCAL_DEVICE_ACTION_RE.test(trimmed) && !SITE_REFERENCE_RE.test(trimmed)) {
    return false;
  }

  // When a site is actively open, default to letting the Site Work Agent handle
  // natural follow-up commands ("top 3 news vacho", "phone number kadho", "Gujarat search kro", etc.)
  return true;
}
