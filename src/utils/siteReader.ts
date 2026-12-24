export interface SiteLink {
  text: string;
  url: string;
}

export interface SiteContacts {
  phones: string[];
  emails: string[];
}

export interface SiteSearchForm {
  actionUrl: string;
  queryParam: string;
  placeholder?: string;
}

export interface SiteFormField {
  name: string;
  type: string;
  label: string;
}

export interface SitePageData {
  url: string;
  hostname: string;
  title: string;
  description: string;
  imageUrl?: string;
  headings: string[];
  contacts: SiteContacts;
  searchForm?: SiteSearchForm;
  formFields: SiteFormField[];
  textContent: string;
  wordCount: number;
  links: SiteLink[];
  fetchedAt: number;
  isFallback?: boolean;
  isLoginPortal?: boolean;
  blocksFrames?: boolean;
  isUserPasted?: boolean;
  fallbackNote?: string;
}

export interface ActiveSiteSummary {
  url: string;
  hostname: string;
  title: string;
  wordCount?: number;
}

export interface SiteActionStep {
  action: 'opened' | 'clicked' | 'searched' | 'extracted' | 'read' | 'filled' | 'compared' | 'notice';
  label: string;
  url?: string;
  detail?: string;
}

const MAX_TEXT_CHARS = 14000;
const MAX_LINKS = 35;
const MAX_SCAN_HTML_CHARS = 450_000;

function decodeHtmlOnce(input: string): string {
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

function decodeHtml(input: string): string {
  const first = decodeHtmlOnce(input);
  // Decode one extra pass if sites double-encode entities (e.g. &amp;amp; -> &amp; -> &)
  const second = /&(?:amp|lt|gt|quot|apos|nbsp|#\d+|#x[0-9a-fA-F]+);/i.test(first)
    ? decodeHtmlOnce(first)
    : first;
  return second.replace(/&(?:amp|lt|gt|quot|apos|nbsp)$/i, '');
}

function getHtmlAttr(tag: string, attrName: string): string | null {
  const regex = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const match = tag.match(regex);
  if (!match) return null;
  return decodeHtml((match[1] ?? match[2] ?? match[3] ?? '').trim());
}

/**
 * Strictly linear O(N) block stripper (avoids catastrophic regex backtracking
 * on massive minified HTML payloads like Instagram, YouTube, or Facebook).
 */
function stripTagBlockLinear(html: string, tagName: string): string {
  const lower = html.toLowerCase();
  const openToken = `<${tagName}`;
  const closeToken = `</${tagName}`;
  const parts: string[] = [];
  let cursor = 0;

  while (cursor < html.length) {
    const startIdx = lower.indexOf(openToken, cursor);
    if (startIdx === -1) {
      parts.push(html.slice(cursor));
      break;
    }

    // Ensure tag boundary (space, >, /, newline, tab)
    const nextChar = lower[startIdx + openToken.length] ?? '';
    if (nextChar && !/[\s>/]/.test(nextChar)) {
      parts.push(html.slice(cursor, startIdx + openToken.length));
      cursor = startIdx + openToken.length;
      continue;
    }

    parts.push(html.slice(cursor, startIdx));
    parts.push(' ');

    const openEndIdx = lower.indexOf('>', startIdx + openToken.length);
    if (openEndIdx === -1) {
      break;
    }
    // Self-closing tag like <script ... />
    if (lower[openEndIdx - 1] === '/') {
      cursor = openEndIdx + 1;
      continue;
    }

    const closeIdx = lower.indexOf(closeToken, openEndIdx + 1);
    if (closeIdx === -1) {
      // Truncated/unclosed script/style block at end of payload — drop remainder safely
      break;
    }
    const closeEndIdx = lower.indexOf('>', closeIdx + closeToken.length);
    cursor = closeEndIdx === -1 ? html.length : closeEndIdx + 1;
  }

  return parts.join('');
}

function stripCommentsLinear(html: string): string {
  const parts: string[] = [];
  let cursor = 0;
  while (cursor < html.length) {
    const startIdx = html.indexOf('<!--', cursor);
    if (startIdx === -1) {
      parts.push(html.slice(cursor));
      break;
    }
    parts.push(html.slice(cursor, startIdx));
    parts.push(' ');
    const endIdx = html.indexOf('-->', startIdx + 4);
    if (endIdx === -1) break;
    cursor = endIdx + 3;
  }
  return parts.join('');
}

function stripTagsLinear(html: string): string {
  const out: string[] = [];
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt === -1) {
      out.push(html.slice(i));
      break;
    }
    out.push(html.slice(i, lt));
    const gt = html.indexOf('>', lt + 1);
    if (gt === -1) break;
    const rawTag = html.slice(lt + 1, gt).trim().toLowerCase();
    const tagWord = rawTag.replace(/^\//, '').split(/[\s/]/, 1)[0] ?? '';
    if (/^(?:p|div|section|article|main|header|footer|li|tr|h[1-6]|br|hr|table|thead|tbody)$/.test(tagWord)) {
      out.push('\n');
    } else if (tagWord === 'td' || tagWord === 'th') {
      out.push(' | ');
    } else {
      out.push(' ');
    }
    i = gt + 1;
  }
  return out.join('');
}

function extractTitleLinear(html: string): string {
  const lower = html.toLowerCase();
  const start = lower.indexOf('<title');
  if (start === -1) return '';
  const openEnd = lower.indexOf('>', start);
  if (openEnd === -1) return '';
  const close = lower.indexOf('</title', openEnd + 1);
  if (close === -1) return '';
  return decodeHtml(html.slice(openEnd + 1, close).replace(/\s+/g, ' ').trim()).slice(0, 160);
}

function extractMetaMapLinear(html: string): Map<string, string> {
  const map = new Map<string, string>();
  const lower = html.toLowerCase();
  // Only scan head region (or first 120 KB) so meta extraction stays instant
  const headEnd = lower.indexOf('</head>');
  const limit = headEnd > 0 ? Math.min(headEnd + 7, 150_000) : Math.min(html.length, 80_000);
  let cursor = 0;

  while (cursor < limit) {
    const start = lower.indexOf('<meta', cursor);
    if (start === -1 || start >= limit) break;
    const nextChar = lower[start + 5] ?? '';
    if (nextChar && !/[\s/>]/.test(nextChar)) {
      cursor = start + 5;
      continue;
    }
    const end = html.indexOf('>', start + 5);
    if (end === -1) break;
    const tag = html.slice(start, end + 1);
    cursor = end + 1;

    const key = (getHtmlAttr(tag, 'name') ?? getHtmlAttr(tag, 'property') ?? '').toLowerCase();
    const content = getHtmlAttr(tag, 'content');
    if (key && content && !map.has(key)) {
      map.set(key, content);
    }
  }
  return map;
}

function extractHeadingsLinear(html: string): string[] {
  const headings: string[] = [];
  const lower = html.toLowerCase();
  let cursor = 0;
  while (cursor < html.length && headings.length < 10) {
    const lt = lower.indexOf('<h', cursor);
    if (lt === -1) break;
    const level = lower[lt + 2];
    const boundary = lower[lt + 3] ?? '';
    if ((level !== '1' && level !== '2' && level !== '3') || (boundary && !/[\s>]/.test(boundary))) {
      cursor = lt + 2;
      continue;
    }
    const openEnd = lower.indexOf('>', lt + 3);
    if (openEnd === -1) break;
    const close = lower.indexOf(`</h${level}`, openEnd + 1);
    if (close === -1) break;
    if (close - openEnd < 600) {
      const clean = decodeHtml(stripTagsLinear(html.slice(openEnd + 1, close)))
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 120);
      if (clean.length >= 2 && !headings.includes(clean)) {
        headings.push(clean);
      }
    }
    cursor = close + 4;
  }
  return headings;
}

function extractLinksLinear(html: string, pageUrl: string, baseUrl: URL | null): SiteLink[] {
  const links: SiteLink[] = [];
  const seenUrls = new Set<string>();
  const lower = html.toLowerCase();
  let cursor = 0;

  while (cursor < html.length && links.length < MAX_LINKS) {
    const lt = lower.indexOf('<a', cursor);
    if (lt === -1) break;
    const boundary = lower[lt + 2] ?? '';
    if (!/\s/.test(boundary)) {
      cursor = lt + 2;
      continue;
    }
    const openEnd = html.indexOf('>', lt + 2);
    if (openEnd === -1 || openEnd - lt > 2000) {
      cursor = lt + 2;
      continue;
    }
    const openTag = html.slice(lt, openEnd + 1);
    const close = lower.indexOf('</a', openEnd + 1);
    if (close === -1) break;
    cursor = close + 3;

    const rawHref = getHtmlAttr(openTag, 'href');
    if (!rawHref) continue;
    const absUrl = resolveSafeHttpUrl(rawHref, baseUrl);
    if (!absUrl || seenUrls.has(absUrl) || absUrl === pageUrl) continue;

    if (close - openEnd > 1200) continue;
    const text = decodeHtml(stripTagsLinear(html.slice(openEnd + 1, close)))
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 90);
    if (text.length < 2) continue;

    seenUrls.add(absUrl);
    links.push({ text, url: absUrl });
  }
  return links;
}

function extractSearchFormLinear(html: string, baseUrl: URL | null): SiteSearchForm | undefined {
  const lower = html.toLowerCase();
  let cursor = 0;
  let formsChecked = 0;

  while (cursor < html.length && formsChecked < 12) {
    const lt = lower.indexOf('<form', cursor);
    if (lt === -1) break;
    const boundary = lower[lt + 5] ?? '';
    if (boundary && !/[\s>]/.test(boundary)) {
      cursor = lt + 5;
      continue;
    }
    const openEnd = html.indexOf('>', lt + 5);
    if (openEnd === -1) break;
    const close = lower.indexOf('</form', openEnd + 1);
    if (close === -1) break;
    formsChecked++;
    const formOpenTag = html.slice(lt, openEnd + 1);
    const formBody = close - openEnd <= 16_000 ? html.slice(openEnd + 1, close) : '';
    cursor = close + 6;

    const method = (getHtmlAttr(formOpenTag, 'method') ?? 'get').toLowerCase();
    if (method !== 'get' || !formBody) continue;
    const rawAction = getHtmlAttr(formOpenTag, 'action') ?? (baseUrl?.toString() ?? '');
    const actionUrl = resolveSafeHttpUrl(rawAction, baseUrl);
    if (!actionUrl) continue;

    const formBodyLower = formBody.toLowerCase();
    let inputCursor = 0;
    while (inputCursor < formBody.length) {
      const iStart = formBodyLower.indexOf('<input', inputCursor);
      if (iStart === -1) break;
      const iEnd = formBody.indexOf('>', iStart + 6);
      if (iEnd === -1) break;
      const tag = formBody.slice(iStart, iEnd + 1);
      inputCursor = iEnd + 1;

      const type = (getHtmlAttr(tag, 'type') ?? 'text').toLowerCase();
      const name = getHtmlAttr(tag, 'name') ?? '';
      const placeholder = getHtmlAttr(tag, 'placeholder') ?? undefined;
      if (!name || type === 'hidden' || type === 'password') continue;

      const isSearchInput =
        type === 'search' ||
        /^(?:q|s|search|query|keyword|keywords|term|search_query|k|text)$/i.test(name) ||
        (placeholder ? /search|find|lookup|શોધ|खोज/i.test(placeholder) : false);

      if (isSearchInput) {
        return { actionUrl, queryParam: name, placeholder };
      }
    }
  }
  return undefined;
}

function extractFormFieldsLinear(html: string): SiteFormField[] {
  const fields: SiteFormField[] = [];
  const seen = new Set<string>();
  const lower = html.toLowerCase();
  let cursor = 0;

  while (cursor < html.length && fields.length < 12) {
    const nextInput = lower.indexOf('<input', cursor);
    const nextTextarea = lower.indexOf('<textarea', cursor);
    const nextSelect = lower.indexOf('<select', cursor);

    let lt = -1;
    let defaultType = 'text';
    for (const [pos, t] of [
      [nextInput, 'text'],
      [nextTextarea, 'textarea'],
      [nextSelect, 'select'],
    ] as const) {
      if (pos !== -1 && (lt === -1 || pos < lt)) {
        lt = pos;
        defaultType = t;
      }
    }
    if (lt === -1) break;
    const end = html.indexOf('>', lt + 1);
    if (end === -1 || end - lt > 1200) {
      cursor = lt + 6;
      continue;
    }
    const tag = html.slice(lt, end + 1);
    cursor = end + 1;

    const type = (getHtmlAttr(tag, 'type') ?? defaultType).toLowerCase();
    if (type === 'hidden' || type === 'submit' || type === 'button' || type === 'password' || type === 'csrf') {
      continue;
    }
    const name = getHtmlAttr(tag, 'name') ?? getHtmlAttr(tag, 'id') ?? '';
    const label = getHtmlAttr(tag, 'placeholder') ?? getHtmlAttr(tag, 'aria-label') ?? name;
    const key = `${name}:${label}`.toLowerCase();
    if (!label || seen.has(key)) continue;
    seen.add(key);
    fields.push({ name: name || label, type, label: label.slice(0, 60) });
  }
  return fields;
}

export function isPrivateIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!ip) return true;

  const mappedMatch = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mappedMatch) {
    return isPrivateIpAddress(mappedMatch[1]);
  }

  if (
    ip === '::1' ||
    ip === '::' ||
    ip.startsWith('fc') ||
    ip.startsWith('fd') ||
    ip.startsWith('fe80:')
  ) {
    return true;
  }

  const ipv4Parts = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Parts) {
    const [a, b, c, d] = ipv4Parts.slice(1).map(Number);
    if ([a, b, c, d].some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
  }

  return false;
}

export function normalizeAndValidatePublicUrl(
  rawInput: string
): { ok: true; url: string; hostname: string } | { ok: false; error: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please enter a valid website link.' };
  }

  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return { ok: false, error: 'Only public http:// or https:// website links are supported.' };
  }

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, error: 'Could not understand that website URL. Example: https://example.com' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only http:// and https:// website links are allowed.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Links with embedded login credentials are not allowed.' };
  }

  const host = parsed.hostname.toLowerCase();
  const cleanHost = host.replace(/^\[|\]$/g, '');

  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    isPrivateIpAddress(cleanHost)
  ) {
    return { ok: false, error: 'Local or private network addresses cannot be opened.' };
  }

  if (!host || !host.includes('.')) {
    return { ok: false, error: 'Please enter a complete website domain (e.g. wikipedia.org).' };
  }

  parsed.hash = '';
  return { ok: true, url: parsed.toString(), hostname: host.replace(/^www\./, '') };
}

export function extractUrlFromMessage(message: string): string | null {
  const fullUrlMatch = message.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/i);
  if (fullUrlMatch) {
    const cleaned = fullUrlMatch[0].replace(/[),.;!?]+$/, '');
    const check = normalizeAndValidatePublicUrl(cleaned);
    if (check.ok) return check.url;
  }

  const domainMatch = message.match(
    /(?:^|\s)((?:www\.)?[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*\.(?:com|in|org|net|edu|gov|ac\.in|co\.in|org\.in|gov\.in|io|ai|app|info|co)(?:\/[^\s<>"{}|\\^`[\]]*)?)/i
  );
  if (domainMatch) {
    const cleaned = domainMatch[1].replace(/[),.;!?]+$/, '');
    const check = normalizeAndValidatePublicUrl(cleaned);
    if (check.ok) return check.url;
  }

  return null;
}

export function wantsDirectWebOpen(message: string): boolean {
  return /(?:open|launch|visit|browse|show|view|khol|kholo|chalu|batav|dekhad|click|jai\s+ne|jao|ખોલ|ખોલો|ઓપન|ચાલુ|બતાવ|દેખાડ|खोल|खोलो|ओपन|चालू|दिखाओ)/i.test(
    message
  );
}

export function extractSiteSearchQuery(message: string): string | null {
  const patterns = [
    /(?:https?:\/\/\S+|\S+\.(?:com|in|org|net|gov|edu|io))\s+(?:open\s+kri\s+ne|open\s+karke|khol\s+ke|kholi\s+ne|par|upr|upar|ma)\s+["']?([^"'.,!?\n]{2,60}?)["']?\s+(?:search|find|sodh|sodho|shodh|સર્ચ|શોધ|सर्च|खोजो)(?:\s+(?:kro|karo|kr|kar|do|de|aapo|please))?$/i,
    /(?:aa\s+site|this\s+site|site)\s+(?:par|upr|upar|ma|on|in)\s+["']?([^"'.,!?\n]{2,60}?)["']?\s+(?:search|find|sodh|sodho|shodh|dekho|batav|શોધ|શોધો|सर्च|खोजो)(?:\s+(?:kro|karo|kr|kar|do|de|aapo|please))?$/i,
    /(?:search|find|lookup|sodh|sodho|khoj|shodh|શોધ|શોધો|खोजो|सर्च)\s+(?:for\s+)?["']?([^"'.,!?\n]{2,60}?)["']?\s*(?:on|in|par|ma|upr|upar|અંદર|પર|માં|पर|में)?\s*(?:this\s+site|this\s+page|site|web|website|aa\s+site|aa\s+page|આ\s+સાઇટ)?$/i,
  ];

  for (const pattern of patterns) {
    const match = message.match(pattern);
    if (match?.[1]) {
      const cleaned = match[1]
        .replace(/^(?:for|the|a|an|about|mane|hu|aa)\s+/i, '')
        .replace(/\s+(?:kro|karo|kr|kar|do|de|aapo|ne|please)$/i, '')
        .trim();
      if (
        cleaned.length >= 2 &&
        !/^(?:site|page|website|web|link|kro|karo|kr|kar|do|de|aapo|please|ne|ma|par)$/i.test(cleaned)
      ) {
        return cleaned;
      }
    }
  }
  return null;
}

function resolveSafeHttpUrl(rawHref: string, baseUrl: URL | null): string | null {
  const cleaned = rawHref.trim();
  if (!cleaned || cleaned.startsWith('#') || /^(?:javascript|mailto|tel|data|blob|file):/i.test(cleaned)) {
    return null;
  }
  try {
    const resolved = baseUrl ? new URL(cleaned, baseUrl) : new URL(cleaned);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return null;
    if (resolved.username || resolved.password) return null;
    resolved.hash = '';
    const host = resolved.hostname.replace(/^\[|\]$/g, '').toLowerCase();
    if (host === 'localhost' || host.endsWith('.local') || isPrivateIpAddress(host)) {
      return null;
    }
    return resolved.toString();
  } catch {
    return null;
  }
}

function extractContacts(text: string): SiteContacts {
  const emails: string[] = [];
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  for (const m of text.match(emailRegex) ?? []) {
    const clean = m.toLowerCase();
    if (!emails.includes(clean) && emails.length < 6) {
      emails.push(clean);
    }
  }

  const phones: string[] = [];
  const phoneRegex = /(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}|\+\d{1,3}[\s-]?\d{3,5}[\s-]?\d{4,6}/g;
  for (const m of text.match(phoneRegex) ?? []) {
    const clean = m.replace(/\s+/g, ' ').trim();
    const digits = clean.replace(/\D/g, '');
    if (digits.length >= 10 && digits.length <= 13 && !phones.some((p) => p.replace(/\D/g, '') === digits)) {
      phones.push(clean);
      if (phones.length >= 6) break;
    }
  }

  return { phones, emails };
}

export function extractPageContent(html: string, pageUrl: string): SitePageData {
  let hostname = '';
  let baseUrl: URL | null = null;
  try {
    baseUrl = new URL(pageUrl);
    hostname = baseUrl.hostname.replace(/^www\./, '');
  } catch {
    hostname = pageUrl;
  }

  // Strip comments and heavy non-content script/style/svg/iframe blocks FIRST in O(N) time
  let safeHtml = stripCommentsLinear(html);
  safeHtml = stripTagBlockLinear(safeHtml, 'script');
  safeHtml = stripTagBlockLinear(safeHtml, 'style');
  safeHtml = stripTagBlockLinear(safeHtml, 'noscript');
  safeHtml = stripTagBlockLinear(safeHtml, 'svg');
  safeHtml = stripTagBlockLinear(safeHtml, 'iframe');
  safeHtml = stripTagBlockLinear(safeHtml, 'template');

  const meta = extractMetaMapLinear(safeHtml);
  const title = extractTitleLinear(safeHtml) || meta.get('og:title') || hostname;
  const description = (meta.get('description') ?? meta.get('og:description') ?? meta.get('twitter:description') ?? '')
    .slice(0, 320)
    .replace(/\s*&[a-zA-Z0-9#]*;?\s*$/, '')
    .trim();
  const rawOgImg = meta.get('og:image') ?? meta.get('twitter:image') ?? '';
  const imageUrl = rawOgImg ? resolveSafeHttpUrl(rawOgImg, baseUrl) ?? undefined : undefined;

  const scanHtml = safeHtml.length > MAX_SCAN_HTML_CHARS ? safeHtml.slice(0, MAX_SCAN_HTML_CHARS) : safeHtml;
  const headings = extractHeadingsLinear(scanHtml);
  const links = extractLinksLinear(scanHtml, pageUrl, baseUrl);
  const searchForm = extractSearchFormLinear(scanHtml, baseUrl);
  const formFields = extractFormFieldsLinear(scanHtml);

  const plainText = decodeHtml(stripTagsLinear(scanHtml));
  const lines = plainText
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').replace(/^\|\s*|\s*\|$/g, '').trim())
    .filter((line) => line.length >= 2);

  const dedupedLines: string[] = [];
  let prevLine = '';
  for (const line of lines) {
    if (line !== prevLine) {
      dedupedLines.push(line);
      prevLine = line;
    }
  }

  const joinedText = dedupedLines.join('\n').slice(0, MAX_TEXT_CHARS).trim();
  const wordCount = joinedText ? joinedText.split(/\s+/).length : 0;
  const contacts = extractContacts(joinedText);

  return {
    url: pageUrl,
    hostname,
    title: title || hostname,
    description,
    imageUrl,
    headings,
    contacts,
    searchForm,
    formFields,
    textContent: joinedText,
    wordCount,
    links,
    fetchedAt: Date.now(),
  };
}

export function buildSiteSearchUrl(
  searchForm: SiteSearchForm | undefined,
  query: string,
  pageUrl: string
): string | null {
  const cleanQuery = query.trim();
  if (!cleanQuery) return null;

  try {
    const parsed = new URL(pageUrl);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host.endsWith('wikipedia.org')) {
      const slug = cleanQuery
        .split(/\s+/)
        .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
        .join('_');
      return `${parsed.origin}/wiki/${encodeURIComponent(slug)}`;
    }
  } catch {
    // Fall through to generic searchForm handling
  }

  if (searchForm) {
    try {
      const target = new URL(searchForm.actionUrl);
      target.searchParams.set(searchForm.queryParam, cleanQuery);
      return target.toString();
    } catch {
      return null;
    }
  }

  try {
    const parsed = new URL(pageUrl);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host.endsWith('youtube.com')) {
      return `https://www.youtube.com/results?search_query=${encodeURIComponent(cleanQuery)}`;
    }
    if (host.endsWith('github.com')) {
      return `https://github.com/search?q=${encodeURIComponent(cleanQuery)}`;
    }
    if (host.endsWith('amazon.in') || host.endsWith('amazon.com')) {
      return `${parsed.origin}/s?k=${encodeURIComponent(cleanQuery)}`;
    }
    if (host.endsWith('flipkart.com')) {
      return `https://www.flipkart.com/search?q=${encodeURIComponent(cleanQuery)}`;
    }
  } catch {
    return null;
  }

  return null;
}

export function findRelevantSubpageUrl(
  links: SiteLink[],
  message: string,
  baseHostname: string
): { url: string; label: string } | null {
  if (!links.length || !message.trim()) return null;

  const queryLower = message.toLowerCase();
  const sameHostLinks = links.filter((link) => {
    try {
      const host = new URL(link.url).hostname.replace(/^www\./, '').toLowerCase();
      return host === baseHostname.toLowerCase();
    } catch {
      return false;
    }
  });

  let bestLink: SiteLink | null = null;
  let bestScore = 0;
  for (const link of sameHostLinks) {
    const linkLabel = link.text.trim().toLowerCase();
    if (linkLabel.length < 3 || linkLabel.length > 40) continue;
    if (
      queryLower.includes(linkLabel) &&
      !/(?:home|main|menu|back|top|more|read|here|next|prev|open|site|page)/i.test(linkLabel)
    ) {
      if (linkLabel.length > bestScore) {
        bestScore = linkLabel.length;
        bestLink = link;
      }
    }
  }
  if (bestLink) {
    return { url: bestLink.url, label: bestLink.text };
  }

  const subpageIntents: Array<{ trigger: RegExp; linkHints: RegExp }> = [
    {
      trigger: /(?:contact|phone|number|email|address|reach|location|સંપર્ક|નંબર|સરનામું|संपर्क|पता)/i,
      linkHints: /(?:contact|reach|support|location|office|help)/i,
    },
    {
      trigger: /(?:price|pricing|plan|cost|fee|fees|tariff|charge|rate|ભાવ|ફી|किंमत|फीस|मूल्य)/i,
      linkHints: /(?:pric|plan|fee|cost|tariff|subscription|package)/i,
    },
    {
      trigger: /(?:about|history|founder|owner|company|mission|team|અમારા\s*વિશે|इतिहास|बारे)/i,
      linkHints: /(?:about|company|team|mission|story|profile)/i,
    },
    {
      trigger: /(?:service|services|product|products|course|courses|menu|catalog|shop|સેવા|કોર્સ|उत्पाद|सेवा)/i,
      linkHints: /(?:service|product|course|program|menu|shop|catalog|store|solution)/i,
    },
    {
      trigger: /(?:career|job|hiring|vacancy|internship|નોકરી|ભરતી|नौकरी)/i,
      linkHints: /(?:career|job|hiring|vacanc|recruit|intern)/i,
    },
    {
      trigger: /(?:faq|policy|privacy|terms|refund|return|shipping|નિયમ|रिफंड)/i,
      linkHints: /(?:faq|privacy|terms|policy|refund|return|shipping)/i,
    },
    {
      trigger: /(?:result|admission|exam|notice|circular|download|form|પરિણામ|પ્રવેશ|નોટિસ|परिणाम)/i,
      linkHints: /(?:result|admission|exam|notice|circular|download|form)/i,
    },
  ];

  for (const intent of subpageIntents) {
    if (!intent.trigger.test(queryLower)) continue;
    for (const link of sameHostLinks) {
      if (intent.linkHints.test(link.text) || intent.linkHints.test(link.url)) {
        return { url: link.url, label: link.text };
      }
    }
  }

  return null;
}

export function detectAppShellInfo(
  html: string,
  page: SitePageData
): { isJsShell: boolean; isLoginPortal: boolean } {
  const isJsShell = page.wordCount < 40 && page.links.length === 0;
  const lowerHtml = html.toLowerCase();
  const sampleText = `${page.title} ${page.description} ${page.textContent}`.toLowerCase();
  const hasLoginSignal =
    /(?:opening your software|sign\s*in|log\s*in|login|salon management|crm|erp|admin panel|portal|dashboard)/i.test(
      sampleText
    ) ||
    /(?:<script[^>]+(?:login|auth|bzlogin|signin)|type\s*=\s*["']password["']|apple-mobile-web-app-title|manifest\.webmanifest)/i.test(
      lowerHtml.slice(0, 20_000)
    );
  return {
    isJsShell,
    isLoginPortal: isJsShell && hasLoginSignal,
  };
}

export function mergeUserPastedSiteData(page: SitePageData, rawPastedText: string): SitePageData {
  const cleaned = rawPastedText
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_TEXT_CHARS);

  const wordCount = cleaned ? cleaned.split(/\s+/).length : 0;
  const contacts = extractContacts(cleaned);
  const firstLine = cleaned.split('\n')[0]?.trim().slice(0, 120) || '';

  return {
    ...page,
    description: firstLine || page.description,
    textContent: cleaned,
    wordCount,
    contacts,
    isFallback: false,
    isUserPasted: true,
    fallbackNote: undefined,
    fetchedAt: Date.now(),
  };
}
