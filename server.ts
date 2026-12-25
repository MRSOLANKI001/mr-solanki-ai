import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'http';
import path from 'path';
import zlib from 'zlib';
import dns from 'node:dns/promises';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'url';
import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type Content,
  type FunctionDeclaration,
} from '@google/genai';
import type { AssistantAction, SavedContact, VoiceLanguage } from './src/types/chat.ts';
import {
  buildAndroidIntentUrl,
  buildCallAction,
  buildOpenAppAction,
  buildTimerAction,
  buildWhatsAppAction,
  findContactByQuery,
  normalizePhoneNumber,
} from './src/utils/assistantActions.ts';
import {
  CHANNEL_META,
  createScheduledId,
  formatScheduledDateTime,
} from './src/utils/scheduledMessages.ts';
import type { ScheduledChannel, ScheduledMessage } from './src/types/chat.ts';
import {
  getWhatsAppCloudConfig,
  summarizeWhatsAppQueue,
  validateCreateWhatsAppJobInput,
  verifyCronBearerToken,
  WhatsAppJobStore,
} from './src/utils/whatsappCloud.ts';
import {
  gatherLiveContext,
  type LiveSource,
} from './src/utils/liveData.ts';
import {
  buildSiteSearchUrl,
  detectAppShellInfo,
  extractPageContent,
  extractSiteSearchQuery,
  extractUrlFromMessage,
  findRelevantSubpageUrl,
  isPrivateIpAddress,
  mergeUserPastedSiteData,
  normalizeAndValidatePublicUrl,
  wantsDirectWebOpen,
  type ActiveSiteSummary,
  type SiteActionStep,
  type SitePageData,
} from './src/utils/siteReader.ts';
import {
  buildDuckDuckGoSiteQuery,
  extractStructuredHighlights,
  resolveLinkFromPage,
  sanitizeFormDraftFields,
  type SiteFormDraft,
} from './src/utils/siteAgent.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT =
  process.env.NODE_ENV !== 'production' &&
  process.env.NGINX_PORT &&
  process.env.PORT === process.env.NGINX_PORT
    ? Number(process.env.DEFAULT_APP_PORT) || 3000
    : Number(process.env.PORT) || Number(process.env.DEFAULT_APP_PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

let cachedAiClient: GoogleGenAI | null = null;
let cachedTtsClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

const CHAT_MODEL_CHAIN = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-4-hydrogen',
  'gemini-3.5-flash',
] as const;

// Remember models currently returning 503 high-demand for 60s so follow-up messages
// skip straight to a healthy model in <1s instead of stalling on repeated 503s.
const modelCooldownUntil = new Map<string, number>();

function getOrderedHealthyModels(): string[] {
  const now = Date.now();
  const ready: string[] = [];
  const cooling: string[] = [];
  for (const model of CHAT_MODEL_CHAIN) {
    const until = modelCooldownUntil.get(model) ?? 0;
    if (until > now) {
      cooling.push(model);
    } else {
      ready.push(model);
    }
  }
  return [...ready, ...cooling];
}

function getErrorStatus(error: unknown): number {
  if (typeof error === 'object' && error !== null && 'status' in error) {
    const num = Number((error as { status?: unknown }).status);
    if (Number.isFinite(num) && num > 0) return num;
  }
  const msg = typeof error === 'object' && error !== null && 'message' in error
    ? String((error as { message?: unknown }).message)
    : String(error);
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) return 429;
  if (msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID') || msg.includes('403')) return 403;
  if (msg.includes('UNAVAILABLE') || msg.includes('503')) return 503;
  return 0;
}

function markModelOverloaded(modelName: string, status: number): void {
  if (status === 429) {
    modelCooldownUntil.set(modelName, Date.now() + 300_000);
  } else if (status === 503 || status === 504 || status === 500 || status === 408) {
    modelCooldownUntil.set(modelName, Date.now() + 300_000);
  }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error('Model response timed out') as Error & { status?: number };
      err.status = 504;
      reject(err);
    }, timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

function buildThinkingConfig(modelName: string) {
  if (modelName === 'gemini-3.1-flash-lite') {
    return { thinkingLevel: ThinkingLevel.MINIMAL };
  }
  if (modelName === 'gemini-4-hydrogen') {
    return { thinkingLevel: ThinkingLevel.LOW };
  }
  return undefined;
}

const ACTION_INTENT_HINT =
  /(?:open|launch|start\s+(?:app|youtube|insta|whatsapp)|\.com|\.in|call\s+|dial\s+|phone\s+|ring\s+|whatsapp|sms|text\s+|send\s+message|massage\s+|msg\s+|mail\s+|email\s+|play\s+(?:song|music|video|garba|bhajan|on\s+youtube)|google\s+(?:khol|open|par\s+search)|map\s+|direction|navigate|route|timer|alarm|countdown|remind|note\s+|save\s+note|open\s+setting|lock\s+app|new\s+chat|switch\s+language|khol|chalu|karde|krde|bhej|moklo|lagav|chalav|ખોલ|ઓપન|ચાલુ|કૉલ|કોલ|ફોન|મેસેજ|વોટ્સ|વ્હોટ્સ|વૉટ્સ|ટાઈમર|નોટ|સેટિંગ|લોક|खोल|ओपन|चालू|कॉल|फोन|मैसेज|संदेश|व्हाट्स|वॉट्स|टाइमर|नोट|सेटिंग|लॉक)/i;

const STRICT_DEVICE_ACTION_HINT =
  /(?:call\s+|dial\s+|phone\s+call|ring\s+|whatsapp|send\s+(?:sms|text|message|whatsapp)|massage\s+|msg\s+|play\s+(?:song|music|video|garba|bhajan|on\s+youtube)|map\s+|direction|navigate|route|timer|alarm|countdown|set\s+reminder|save\s+note|open\s+setting|lock\s+app|new\s+chat|switch\s+language|કૉલ|કોલ|મેસેજ|વોટ્સ|વ્હોટ્સ|વૉટ્સ|ટાઈમર|નોટ|સેટિંગ|લોક|कॉल|मैसेज|संदेश|व्हाट्स|वॉट्स|टाइमर|नोट|सेटिंग|लॉक)/i;

const LIVE_QUERY_WHEN_SITE_ACTIVE_HINT =
  /(?:weather|mausam|havaman|temperature|rain|forecast|gold|silver|sonu|chandi|petrol|diesel|cng|currency|exchange|dollar|usd|eur|gbp|aed|crypto|bitcoin|btc|eth|solana|score|cricket|ipl|news|samachar|headline|aaj\s+no\s+bhav|today\s+rate|હવામાન|સોનું|ચાંદી|પેટ્રોલ|સમાચાર|मौसम|सोना|चांदी|पेट्रोल|समाचार)/i;

function mightBeActionRequest(message: string): boolean {
  return ACTION_INTENT_HINT.test(message);
}

const SITE_CACHE_TTL_MS = 180_000;
const SITE_CACHE_MAX_ENTRIES = 25;
const SITE_FETCH_TIMEOUT_MS = 6_000;
const SITE_MAX_BYTES = 3_145_728; // 3 MB parsed HTML window
const SITE_HARD_CONTENT_LENGTH_LIMIT = 12_582_912; // 12 MB safety ceiling
const SITE_MAX_REDIRECTS = 3;
const SITE_USER_AGENT =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

const sitePageCache = new Map<string, SitePageData>();

class SiteFetchError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
  }
}

async function assertPublicDns(hostname: string): Promise<void> {
  const cleanHost = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!cleanHost) {
    throw new SiteFetchError('Invalid website hostname.', 400);
  }
  if (isPrivateIpAddress(cleanHost)) {
    throw new SiteFetchError('Local or private network addresses cannot be opened.', 400);
  }

  // If it's a literal IPv4/IPv6 that passed isPrivateIpAddress, no DNS lookup needed
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(cleanHost) || cleanHost.includes(':')) {
    return;
  }

  let records: Array<{ address: string; family: number }>;
  try {
    records = await withTimeout(dns.lookup(cleanHost, { all: true, verbatim: true }), 3500);
  } catch {
    throw new SiteFetchError('Could not find that website address. Please check the link.', 502);
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw new SiteFetchError('Could not resolve that website address.', 502);
  }

  for (const record of records) {
    if (isPrivateIpAddress(record.address)) {
      throw new SiteFetchError('Local or private network addresses cannot be opened.', 400);
    }
  }
}

async function readResponseTextWithLimit(
  response: globalThis.Response,
  maxBytes: number
): Promise<string> {
  const declaredLen = Number(response.headers.get('content-length') ?? 0);
  if (Number.isFinite(declaredLen) && declaredLen > SITE_HARD_CONTENT_LENGTH_LIMIT) {
    throw new SiteFetchError('This page is too large to read directly.', 413);
  }

  if (!response.body) {
    const text = await response.text();
    return text.slice(0, maxBytes);
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        const remaining = maxBytes - total;
        if (remaining <= 0) {
          await reader.cancel().catch(() => {});
          break;
        }
        if (value.byteLength > remaining) {
          chunks.push(value.subarray(0, remaining));
          total += remaining;
          await reader.cancel().catch(() => {});
          break;
        }
        chunks.push(value);
        total += value.byteLength;
      }
    }
  } finally {
    reader.releaseLock();
  }

  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}

function execCurlSingleHop(
  url: string
): Promise<{ status: number; contentType: string; location: string; blocksFrames: boolean; body: string }> {
  return new Promise((resolve, reject) => {
    execFile(
      'curl',
      [
        '-sS',
        '-i',
        '--compressed',
        '--max-redirs',
        '0',
        '--proto',
        '=http,https',
        '--connect-timeout',
        '4',
        '--max-time',
        '8',
        '--max-filesize',
        String(SITE_MAX_BYTES),
        '-A',
        SITE_USER_AGENT,
        '-H',
        'Accept: text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
        '-H',
        'Accept-Language: en-IN,en;q=0.9,gu;q=0.8,hi;q=0.8',
        url,
      ],
      { maxBuffer: SITE_MAX_BYTES + 524_288, timeout: 9_000 },
      (err, stdout) => {
        const raw = typeof stdout === 'string' ? stdout : String(stdout ?? '');
        if (err && !raw.includes('HTTP/')) {
          reject(new SiteFetchError('Could not load this website right now.', 502));
          return;
        }
        // Handle HTTP/1.1 100 Continue or proxy headers by finding the final header block before body
        let headerEndIdx = raw.indexOf('\r\n\r\n');
        let sepLen = 4;
        if (headerEndIdx === -1) {
          headerEndIdx = raw.indexOf('\n\n');
          sepLen = 2;
        }
        if (headerEndIdx === -1) {
          reject(new SiteFetchError('Website returned an unreadable response.', 502));
          return;
        }

        let headerBlock = raw.slice(0, headerEndIdx);
        let body = raw.slice(headerEndIdx + sepLen);
        while (
          /^HTTP\/\d(?:\.\d)?\s+(?:1\d\d\b|200\s+connection\s+established\b)/i.test(headerBlock)
        ) {
          let nextIdx = body.indexOf('\r\n\r\n');
          let nextSep = 4;
          if (nextIdx === -1) {
            nextIdx = body.indexOf('\n\n');
            nextSep = 2;
          }
          if (nextIdx === -1) {
            if (/^HTTP\/\d(?:\.\d)?\s+\d{3}\b/i.test(body)) {
              headerBlock = body;
              body = '';
            }
            break;
          }
          headerBlock = body.slice(0, nextIdx);
          body = body.slice(nextIdx + nextSep);
        }

        const headerLines = headerBlock.split(/\r?\n/);
        const statusMatch = headerLines[0]?.match(/^HTTP\/\S+\s+(\d{3})/);
        const status = statusMatch ? Number(statusMatch[1]) : 200;
        let contentType = '';
        let location = '';
        let xFrameOptions = '';
        let csp = '';
        for (const line of headerLines.slice(1)) {
          const colonIdx = line.indexOf(':');
          if (colonIdx === -1) continue;
          const name = line.slice(0, colonIdx).trim().toLowerCase();
          const val = line.slice(colonIdx + 1).trim();
          if (name === 'content-type') contentType = val;
          else if (name === 'location') location = val;
          else if (name === 'x-frame-options') xFrameOptions = val;
          else if (name === 'content-security-policy') csp = val;
        }
        const blocksFrames =
          /(?:deny|sameorigin)/i.test(xFrameOptions) ||
          /frame-ancestors\s+(?:'none'|'self')/i.test(csp);
        resolve({ status, contentType, location, blocksFrames, body: body.slice(0, SITE_MAX_BYTES) });
      }
    );
  });
}

async function buildFallbackSitePage(
  url: string,
  hostname: string,
  reason: string,
  existing?: SitePageData
): Promise<SitePageData> {
  let liveSummary = '';
  let liveLinks: Array<{ text: string; url: string }> = existing?.links ? [...existing.links] : [];

  try {
    const live = await withTimeout(
      gatherLiveContext(`${hostname} website official details`, 'en-US'),
      4500
    );
    if (live.contextText) {
      // Strip internal timestamp header line for clean display inside Live Web Browser
      liveSummary = live.contextText
        .replace(/^Current Live Date & Time[\s\S]*?\n\n?/i, '')
        .trim()
        .slice(0, 4000);
    }
    const existingUrls = new Set(liveLinks.map((l) => l.url));
    for (const src of live.sources) {
      if (!src?.url || !/^https?:\/\//i.test(src.url) || existingUrls.has(src.url)) continue;
      existingUrls.add(src.url);
      liveLinks.push({
        text: (src.title || src.source || hostname).slice(0, 75),
        url: src.url,
      });
      if (liveLinks.length >= 12) break;
    }
  } catch {
    // Graceful minimal fallback card if web search also times out
  }

  const combinedText = [existing?.textContent || '', liveSummary]
    .filter((s) => s.trim().length > 0)
    .join('\n\n')
    .trim();

  return {
    url,
    hostname,
    title: existing?.title && existing.title !== hostname ? existing.title : hostname,
    description: existing?.description || reason,
    imageUrl: existing?.imageUrl,
    headings: existing?.headings ?? [],
    contacts: existing?.contacts ?? { phones: [], emails: [] },
    searchForm: existing?.searchForm,
    formFields: existing?.formFields ?? [],
    textContent: combinedText || reason,
    wordCount: combinedText ? combinedText.split(/\s+/).length : 0,
    links: liveLinks,
    fetchedAt: Date.now(),
    isFallback: true,
    isLoginPortal: existing?.isLoginPortal,
    blocksFrames: existing?.blocksFrames,
    fallbackNote: reason,
  };
}

function cacheSitePage(initialUrl: string, pageData: SitePageData): SitePageData {
  if (sitePageCache.size >= SITE_CACHE_MAX_ENTRIES) {
    const oldestKey = sitePageCache.keys().next().value;
    if (oldestKey) sitePageCache.delete(oldestKey);
  }
  sitePageCache.set(initialUrl, pageData);
  if (pageData.url !== initialUrl) {
    sitePageCache.set(pageData.url, pageData);
  }
  return pageData;
}

async function fetchSafeSitePage(rawUrl: string, forceRefresh = false): Promise<SitePageData> {
  const initialCheck = normalizeAndValidatePublicUrl(rawUrl);
  if (!initialCheck.ok) {
    throw new SiteFetchError(initialCheck.error, 400);
  }

  const now = Date.now();
  if (!forceRefresh) {
    const cached = sitePageCache.get(initialCheck.url);
    if (cached && now - cached.fetchedAt < SITE_CACHE_TTL_MS) {
      return cached;
    }
  }

  let currentUrl = initialCheck.url;
  let currentHostname = initialCheck.hostname;
  let finalHtml = '';
  let finalContentType = '';
  let finalBlocksFrames = false;

  for (let hop = 0; hop <= SITE_MAX_REDIRECTS; hop++) {
    const check = normalizeAndValidatePublicUrl(currentUrl);
    if (!check.ok) {
      throw new SiteFetchError(check.error, 400);
    }
    currentHostname = check.hostname;
    const parsedUrl = new URL(check.url);
    await assertPublicDns(parsedUrl.hostname);

    let status = 0;
    let contentType = '';
    let location = '';
    let blocksFrames = false;
    let body = '';

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SITE_FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(check.url, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': SITE_USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-IN,en;q=0.9,gu;q=0.8,hi;q=0.8',
        },
      });
      status = response.status;
      contentType = response.headers.get('content-type') ?? '';
      location = response.headers.get('location') ?? '';
      const xFrame = response.headers.get('x-frame-options') ?? '';
      const csp = response.headers.get('content-security-policy') ?? '';
      blocksFrames =
        /(?:deny|sameorigin)/i.test(xFrame) ||
        /frame-ancestors\s+(?:'none'|'self')/i.test(csp);

      if (status >= 300 && status < 400 && location) {
        await response.body?.cancel().catch(() => {});
      } else if (status === 403 || status === 406 || status === 429 || status === 503 || status === 202) {
        await response.body?.cancel().catch(() => {});
        const curlRes = await execCurlSingleHop(check.url);
        status = curlRes.status;
        contentType = curlRes.contentType;
        location = curlRes.location;
        blocksFrames = curlRes.blocksFrames || blocksFrames;
        body = curlRes.body;
      } else if (status >= 200 && status < 300) {
        body = await readResponseTextWithLimit(response, SITE_MAX_BYTES);
      } else {
        await response.body?.cancel().catch(() => {});
        const fallback = await buildFallbackSitePage(
          check.url,
          check.hostname,
          `This website returned status ${status}. Showing public web information below — tap Open Directly to view the full site.`
        );
        return cacheSitePage(initialCheck.url, fallback);
      }
    } catch (err) {
      if (err instanceof SiteFetchError && err.status === 400) {
        throw err;
      }
      try {
        const curlRes = await execCurlSingleHop(check.url);
        status = curlRes.status;
        contentType = curlRes.contentType;
        location = curlRes.location;
        blocksFrames = curlRes.blocksFrames;
        body = curlRes.body;
      } catch {
        const fallback = await buildFallbackSitePage(
          check.url,
          check.hostname,
          'This website did not respond fast enough or blocked automated access. Showing live public web details below — tap Open Directly to visit it.'
        );
        return cacheSitePage(initialCheck.url, fallback);
      }
    } finally {
      clearTimeout(timer);
    }

    if (status >= 300 && status < 400 && location) {
      if (hop === SITE_MAX_REDIRECTS) {
        const fallback = await buildFallbackSitePage(
          check.url,
          check.hostname,
          'This website redirected multiple times. Tap Open Directly to open it in your browser.'
        );
        return cacheSitePage(initialCheck.url, fallback);
      }
      let nextUrl = '';
      try {
        nextUrl = new URL(location, check.url).toString();
      } catch {
        throw new SiteFetchError('Website returned an invalid redirect link.', 502);
      }
      currentUrl = nextUrl;
      continue;
    }

    if (status < 200 || status >= 300 || status === 202) {
      const reason =
        status === 403 || status === 401 || status === 202
          ? 'This website blocks automatic reading or needs login/app verification. Showing live public web info below — tap Open Directly to view the full site.'
          : `This website could not be read directly right now (status ${status}). Showing live public web info below.`;
      const fallback = await buildFallbackSitePage(check.url, check.hostname, reason);
      return cacheSitePage(initialCheck.url, fallback);
    }

    finalHtml = body;
    finalContentType = contentType;
    finalBlocksFrames = blocksFrames;
    currentUrl = check.url;
    break;
  }

  if (
    finalContentType &&
    !/(?:text\/html|application\/xhtml\+xml|text\/plain|text\/xml|application\/xml)/i.test(
      finalContentType
    )
  ) {
    throw new SiteFetchError(
      'This link points to a file or media download rather than a readable webpage.',
      400
    );
  }

  let pageData = extractPageContent(finalHtml, currentUrl);
  pageData.blocksFrames = finalBlocksFrames;
  const shellInfo = detectAppShellInfo(finalHtml, pageData);
  if (shellInfo.isLoginPortal) {
    pageData.isLoginPortal = true;
  }
  // Enrich JS-only SPA shells (like Instagram, YouTube, Bonanza Luxe, or bot-challenge pages)
  if (shellInfo.isJsShell) {
    const note = shellInfo.isLoginPortal
      ? `This is a login-protected software app (${pageData.title || currentHostname}). Open Directly to sign in safely — then tap Paste Data below to paste any report, bill, or screen text so AI can analyze and work on it.`
      : finalBlocksFrames
        ? 'This site loads via JavaScript and blocks embedded frames. Tap Open Directly to view it, or tap Paste Data below to paste screen text for AI work.'
        : 'This site loads most of its content via app/JavaScript. Showing live public web info below — tap Open Directly, Live Frame, or Paste Data to work on it.';
    pageData = await buildFallbackSitePage(currentUrl, currentHostname, note, pageData);
  }

  return cacheSitePage(initialCheck.url, pageData);
}

function buildSiteWorkspaceContext(
  primary: SitePageData,
  subpage: SitePageData | null,
  actionLog: SiteActionStep[]
): string {
  const parts: string[] = [
    `CURRENTLY OPEN WEBSITE: ${primary.title} (${primary.url})`,
    actionLog.length > 0
      ? `LIVE ACTIONS PERFORMED:\n${actionLog.map((s) => `- ${s.action.toUpperCase()}: ${s.label}${s.url ? ` (${s.url})` : ''}`).join('\n')}`
      : '',
    primary.description ? `DESCRIPTION: ${primary.description}` : '',
    primary.headings.length > 0 ? `KEY HEADINGS: ${primary.headings.join(' | ')}` : '',
    primary.contacts.phones.length > 0 || primary.contacts.emails.length > 0
      ? `EXTRACTED CONTACTS: Phones: ${primary.contacts.phones.join(', ') || 'none'} | Emails: ${primary.contacts.emails.join(', ') || 'none'}`
      : '',
    primary.searchForm
      ? `SITE SEARCH AVAILABLE: Yes (${primary.searchForm.actionUrl})`
      : '',
    primary.formFields.length > 0
      ? `FORM FIELDS DETECTED: ${primary.formFields.map((f) => `${f.label} (${f.type})`).join(', ')}`
      : '',
    `PAGE TEXT (${primary.wordCount} words):\n${primary.textContent.slice(0, 9000)}`,
  ].filter(Boolean);

  if (subpage && subpage.url !== primary.url && subpage.textContent.trim()) {
    parts.push(
      `\nFOLLOWED SUBPAGE: ${subpage.title} (${subpage.url})\n${subpage.textContent.slice(0, 4500)}`
    );
  }

  if (primary.links.length > 0) {
    const linkLines = primary.links
      .slice(0, 18)
      .map((l) => `- ${l.text}: ${l.url}`)
      .join('\n');
    parts.push(`\nCLICKABLE PAGE LINKS:\n${linkLines}`);
  }

  return parts.join('\n');
}

function toActiveSiteSummary(page: SitePageData): ActiveSiteSummary {
  return {
    url: page.url,
    hostname: page.hostname,
    title: page.title,
    wordCount: page.wordCount,
  };
}

function mergeSources(siteSources: LiveSource[], liveSources: LiveSource[]): LiveSource[] {
  const seen = new Set<string>();
  const out: LiveSource[] = [];
  for (const s of [...siteSources, ...liveSources]) {
    if (!s?.url || seen.has(s.url)) continue;
    seen.add(s.url);
    out.push(s);
    if (out.length >= 5) break;
  }
  return out;
}

const SITE_AGENT_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'web_navigate',
    description:
      'Open any public website URL directly and return its live text content, headings, contacts, form fields, and clickable links.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        url: { type: Type.STRING, description: 'Full http(s) URL or domain to open.' },
      },
      required: ['url'],
    },
  },
  {
    name: 'web_search_site',
    description:
      'Search inside the currently open website for a topic, product, person, article, or service and open the results page (uses site-scoped live web search if the site blocks direct search).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Exact search words to look up on this website.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'web_click_link',
    description:
      'Click/open a link discovered on the currently open website by matching its label text or URL, then read the destination page.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        target: { type: Type.STRING, description: 'Visible link text or URL from the current page.' },
      },
      required: ['target'],
    },
  },
  {
    name: 'web_extract_data',
    description:
      'Extract structured prices, phone numbers, emails, dates, and high-signal bullet lines from the currently open website page.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        focus: {
          type: Type.STRING,
          description: 'What to focus on extracting (e.g., prices, contacts, news, dates, comparison).',
        },
      },
      required: ['focus'],
    },
  },
  {
    name: 'web_search_web',
    description:
      'Run a live public web search to gather fresh facts, prices, news, or details when the open site is JS-only, login-gated, or needs extra comparison.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Clear search query for live public web results.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'web_prepare_form_draft',
    description:
      'Safely prepare a filled draft for non-sensitive form fields (name, email, phone, city, subject, message, etc.) so the user can review and copy them. Never include passwords, OTPs, PINs, cards, or payment secrets.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        fields_json: {
          type: Type.STRING,
          description:
            'JSON array string of objects with keys: name, label, value, type. Example: [{"name":"full_name","label":"Full Name","value":"Raj","type":"text"}]',
        },
        note: {
          type: Type.STRING,
          description: 'Short plain-language note explaining what the user should verify before submitting.',
        },
      },
      required: ['fields_json', 'note'],
    },
  },
];

async function resolvePageSearchTargetUrl(
  page: SitePageData,
  query: string
): Promise<string | null> {
  let searchTargetUrl = buildSiteSearchUrl(page.searchForm, query, page.url);
  if (page.hostname.toLowerCase().endsWith('wikipedia.org')) {
    try {
      const origin = new URL(page.url).origin;
      const apiUrl = `${origin}/w/api.php?action=opensearch&search=${encodeURIComponent(query)}&limit=1&format=json`;
      await assertPublicDns(new URL(apiUrl).hostname);
      const wikiRes = await fetch(apiUrl, {
        headers: { 'User-Agent': 'MRSolankiAI/1.0 (https://example.com)' },
        signal: AbortSignal.timeout(3500),
      });
      if (wikiRes.ok) {
        const data = (await wikiRes.json()) as unknown;
        const urls = Array.isArray(data) && Array.isArray(data[3]) ? data[3] : [];
        const firstUrl = typeof urls[0] === 'string' ? urls[0] : '';
        const check = normalizeAndValidatePublicUrl(firstUrl);
        if (check.ok) {
          searchTargetUrl = check.url;
        }
      }
    } catch {
      const slug = encodeURIComponent(query.trim().replace(/\s+/g, '_'));
      searchTargetUrl = `${new URL(page.url).origin}/wiki/${slug}`;
    }
  }
  return searchTargetUrl;
}

function summarizePageForTool(page: SitePageData) {
  const highlights = extractStructuredHighlights(page);
  return {
    url: page.url,
    hostname: page.hostname,
    title: page.title,
    description: page.description.slice(0, 300),
    isFallback: Boolean(page.isFallback),
    isLoginPortal: Boolean(page.isLoginPortal),
    blocksFrames: Boolean(page.blocksFrames),
    isUserPasted: Boolean(page.isUserPasted),
    wordCount: page.wordCount,
    headings: page.headings.slice(0, 12),
    contacts: {
      phones: highlights.phones,
      emails: highlights.emails,
    },
    prices: highlights.prices,
    dates: highlights.dates,
    formFields: page.formFields.slice(0, 12).map((f) => ({
      name: f.name,
      label: f.label,
      type: f.type,
    })),
    links: page.links.slice(0, 20).map((l) => ({
      text: l.text.slice(0, 65),
      url: l.url,
    })),
    textSnippet: page.textContent.slice(0, 6500),
  };
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  if (cachedAiClient && cachedApiKey === apiKey) {
    return cachedAiClient;
  }
  cachedApiKey = apiKey;
  cachedTtsClient = null;
  cachedAiClient = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  return cachedAiClient;
}

function getTtsGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  if (cachedTtsClient && cachedApiKey === apiKey) {
    return cachedTtsClient;
  }
  cachedApiKey = apiKey;
  cachedTtsClient = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  return cachedTtsClient;
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error: unknown) {
      lastError = error;
      const status =
        typeof error === 'object' && error !== null && 'status' in error
          ? Number((error as { status?: unknown }).status)
          : 0;
      const isRetryable = status === 503 || status === 500 || status === 504 || status === 0;
      if (!isRetryable || attempt === maxAttempts) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
    }
  }
  throw lastError;
}

function mapGeminiError(error: unknown): { status: number; message: string } {
  const errObj =
    typeof error === 'object' && error !== null
      ? (error as { status?: number; message?: string })
      : {};
  const rawMessage = errObj.message ?? String(error);
  const status = typeof errObj.status === 'number' ? errObj.status : 500;

  if (status === 403 || rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'API key could not be authorized. Please check your Gemini API key in Settings > Secrets.',
    };
  }
  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Rate limit reached for Gemini API. Please wait a moment and try again.',
    };
  }
  if (status === 400) {
    return {
      status: 400,
      message: 'The request could not be processed. Please rephrase and try again.',
    };
  }
  if (status === 503 || status === 504 || rawMessage.includes('UNAVAILABLE')) {
    return {
      status: 503,
      message: 'AI server is busy for a moment. Tap Retry below to get your answer.',
    };
  }
  return {
    status: 500,
    message: 'Temporary connection issue with AI. Tap Retry below.',
  };
}

interface IncomingHistoryItem {
  role: 'user' | 'assistant';
  content: string;
}

function buildLanguageDirective(language: string): string {
  switch (language) {
    case 'gu-IN':
      return 'Preferred language is Gujarati (ગુજરાતી). If the user writes or speaks in Gujarati (or Romanized Gujarati like "kri ne", "kro", "che", "ketlo", "batav", "mane"), respond naturally in clear Gujarati script without mixing Hindi words. If they switch to English or Hindi, match their language.';
    case 'hi-IN':
      return 'Preferred language is Hindi (हिन्दी). If the user writes or speaks in Hindi, respond naturally in clear Devanagari Hindi script. If they switch languages, match the language of their message.';
    default:
      return 'Respond in the same language the user writes or speaks in (English, Gujarati, or Hindi). Note: Romanized phrases containing Gujarati words like "kri ne", "kro", "che", "ketlo", "kholo", "nathi", "mane", "tame", "aaj no" are Gujarati (reply in clean Gujarati script or English, NOT Devanagari Hindi). Default to clear, natural English when unspecified.';
  }
}

const ASSISTANT_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'open_app',
    description:
      'Open an app or website requested by the user (such as YouTube, WhatsApp, Instagram, Facebook, Google Maps, Gmail, Spotify, Telegram, Amazon, Flipkart, Paytm, PhonePe, Google Pay, Calendar, Calculator, or any URL).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        appName: {
          type: Type.STRING,
          description: 'The name of the app or website domain to open.',
        },
      },
      required: ['appName'],
    },
  },
  {
    name: 'make_call',
    description: 'Place a phone call to a phone number or saved contact name.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        target: {
          type: Type.STRING,
          description: 'The phone number or contact name to call.',
        },
      },
      required: ['target'],
    },
  },
  {
    name: 'send_whatsapp',
    description: 'Open WhatsApp to send a message to a phone number or contact name.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        target: {
          type: Type.STRING,
          description: 'The recipient phone number or contact name.',
        },
        message: {
          type: Type.STRING,
          description: 'Optional message text to pre-fill in WhatsApp.',
        },
      },
      required: ['target'],
    },
  },
  {
    name: 'send_sms',
    description: 'Open the SMS app to send a text message to a phone number.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        phoneNumber: {
          type: Type.STRING,
          description: 'The recipient phone number.',
        },
        message: {
          type: Type.STRING,
          description: 'The SMS message body.',
        },
      },
      required: ['phoneNumber'],
    },
  },
  {
    name: 'send_email',
    description: 'Open the email app to compose an email.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        to: { type: Type.STRING, description: 'Recipient email address.' },
        subject: { type: Type.STRING, description: 'Email subject line.' },
        body: { type: Type.STRING, description: 'Email body text.' },
      },
      required: ['to'],
    },
  },
  {
    name: 'play_youtube',
    description: 'Search and play a video, song, garba, bhajan, or topic on YouTube.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'The video or song search query for YouTube.',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'search_web',
    description: 'Open a Google search for a query when the user asks to search the web.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'The search query.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'open_maps',
    description: 'Open Google Maps to find a place or get directions.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        destination: {
          type: Type.STRING,
          description: 'Place name, address, or destination.',
        },
      },
      required: ['destination'],
    },
  },
  {
    name: 'set_timer',
    description: 'Start a live countdown timer inside the app.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        durationSeconds: {
          type: Type.NUMBER,
          description: 'Timer length in seconds (e.g., 120 for 2 minutes).',
        },
        label: {
          type: Type.STRING,
          description: 'Optional label for the timer.',
        },
      },
      required: ['durationSeconds'],
    },
  },
  {
    name: 'add_note',
    description: 'Save a quick note or reminder locally in the app.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        noteText: {
          type: Type.STRING,
          description: 'The text of the note or reminder.',
        },
      },
      required: ['noteText'],
    },
  },
  {
    name: 'schedule_message',
    description:
      'Schedule a message or reminder note for a specific date and time so the user gets alerted to send it in WhatsApp, SMS, Email, or another app.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        channel: {
          type: Type.STRING,
          description: 'One of: whatsapp, sms, email, other.',
        },
        appName: {
          type: Type.STRING,
          description: 'App name such as WhatsApp, Messages, Gmail, Instagram, or Telegram.',
        },
        recipientName: {
          type: Type.STRING,
          description: 'Recipient name or reminder title.',
        },
        recipientAddress: {
          type: Type.STRING,
          description: 'Phone number, email address, or optional username.',
        },
        message: {
          type: Type.STRING,
          description: 'Exact message or note text to send at that date/time.',
        },
        scheduledIso: {
          type: Type.STRING,
          description: 'Target date & time in ISO 8601 format (e.g. 2026-12-23T09:00:00+05:30).',
        },
      },
      required: ['message', 'scheduledIso'],
    },
  },
  {
    name: 'app_control',
    description: 'Control MR SOLANKI AI itself (open settings, lock app, start new chat, or switch voice language).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        command: {
          type: Type.STRING,
          description: 'One of: open_settings, lock_app, new_chat, switch_language.',
        },
        targetLanguage: {
          type: Type.STRING,
          description: 'When command is switch_language, one of: en-US, gu-IN, hi-IN.',
        },
      },
      required: ['command'],
    },
  },
];

function mapFunctionCallToAction(
  name: string,
  args: Record<string, unknown>,
  contacts: SavedContact[],
  language: VoiceLanguage
): { reply: string; action: AssistantAction } | null {
  const str = (key: string) => (typeof args[key] === 'string' ? (args[key] as string).trim() : '');

  switch (name) {
    case 'open_app': {
      const appName = str('appName');
      if (!appName) return null;
      return buildOpenAppAction(appName, language);
    }
    case 'make_call': {
      const target = str('target');
      if (!target) return null;
      return buildCallAction(target, contacts, language);
    }
    case 'send_whatsapp': {
      const target = str('target');
      const message = str('message');
      return buildWhatsAppAction(target, message, contacts, language);
    }
    case 'send_sms': {
      const phone = normalizePhoneNumber(str('phoneNumber'));
      const message = str('message');
      if (!phone) return null;
      const url = message
        ? `sms:${phone}?body=${encodeURIComponent(message)}`
        : `sms:${phone}`;
      return {
        reply: `Opening SMS to ${phone}.`,
        action: {
          type: 'send_sms',
          label: `SMS ${phone}`,
          subtitle: message || 'Open Messages',
          targetUrl: url,
          openInNewTab: false,
          phoneNumber: phone,
          messageText: message || undefined,
        },
      };
    }
    case 'send_email': {
      const to = str('to');
      if (!to) return null;
      const subject = str('subject');
      const body = str('body');
      const params = new URLSearchParams();
      if (subject) params.set('subject', subject);
      if (body) params.set('body', body);
      const qs = params.toString();
      return {
        reply: `Opening email composer for ${to}.`,
        action: {
          type: 'send_email',
          label: `Email ${to}`,
          subtitle: subject || 'Compose email',
          targetUrl: `mailto:${encodeURIComponent(to)}${qs ? `?${qs}` : ''}`,
          openInNewTab: false,
          emailAddress: to,
          emailSubject: subject || undefined,
        },
      };
    }
    case 'play_youtube': {
      const query = str('query');
      if (!query) return null;
      const ytUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
      return {
        reply: `Opening YouTube for "${query}".`,
        action: {
          type: 'play_youtube',
          label: 'Play on YouTube',
          subtitle: query,
          targetUrl: ytUrl,
          androidIntentUrl: buildAndroidIntentUrl(ytUrl, 'com.google.android.youtube'),
          openInNewTab: true,
          query,
        },
      };
    }
    case 'search_web': {
      const query = str('query');
      if (!query) return null;
      return {
        reply: `Searching Google for "${query}".`,
        action: {
          type: 'search_web',
          label: 'Search Google',
          subtitle: query,
          targetUrl: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
          openInNewTab: true,
          query,
        },
      };
    }
    case 'open_maps': {
      const destination = str('destination');
      if (!destination) return null;
      const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(destination)}`;
      return {
        reply: `Opening Google Maps for ${destination}.`,
        action: {
          type: 'open_maps',
          label: `Maps: ${destination}`,
          subtitle: 'Open in Google Maps',
          targetUrl: mapsUrl,
          androidIntentUrl: buildAndroidIntentUrl(mapsUrl, 'com.google.android.apps.maps'),
          openInNewTab: true,
          query: destination,
        },
      };
    }
    case 'set_timer': {
      const duration = Number(args.durationSeconds);
      if (!Number.isFinite(duration) || duration <= 0) return null;
      return buildTimerAction(duration, str('label') || undefined, language);
    }
    case 'add_note': {
      const noteText = str('noteText');
      if (!noteText) return null;
      return {
        reply: `Saved note: "${noteText}".`,
        action: {
          type: 'add_note',
          label: 'Note Saved',
          subtitle: noteText,
          noteText,
        },
      };
    }
    case 'schedule_message': {
      const msg = str('message');
      const iso = str('scheduledIso');
      const parsedMs = iso ? Date.parse(iso) : NaN;
      if (!msg || !Number.isFinite(parsedMs)) return null;
      const rawChannel = str('channel').toLowerCase();
      const channel: ScheduledChannel =
        rawChannel === 'sms' || rawChannel === 'email' || rawChannel === 'other'
          ? rawChannel
          : 'whatsapp';
      const rawRecipient = str('recipientName');
      const rawAddress = str('recipientAddress');
      const matchedContact = rawRecipient ? findContactByQuery(rawRecipient, contacts) : null;
      const scheduledMessage: ScheduledMessage = {
        id: createScheduledId(),
        channel,
        appName: str('appName') || CHANNEL_META[channel].shortLabel,
        recipientName: matchedContact?.name || rawRecipient || rawAddress || 'Reminder',
        recipientAddress: rawAddress || matchedContact?.phone || '',
        message: msg.slice(0, 1500),
        scheduledFor: parsedMs,
        createdAt: Date.now(),
        status: 'pending',
      };
      const whenLabel = formatScheduledDateTime(scheduledMessage.scheduledFor);
      return {
        reply: `Scheduled ${scheduledMessage.appName} message for ${whenLabel} (${scheduledMessage.recipientName}: "${scheduledMessage.message}").`,
        action: {
          type: 'schedule_message',
          label: `Scheduled · ${whenLabel}`,
          subtitle: `${scheduledMessage.appName} → ${scheduledMessage.recipientName}`,
          scheduledMessage,
        },
      };
    }
    case 'app_control': {
      const cmd = str('command');
      if (
        cmd === 'open_settings' ||
        cmd === 'lock_app' ||
        cmd === 'new_chat' ||
        cmd === 'switch_language'
      ) {
        const targetLang = str('targetLanguage');
        const validLang: VoiceLanguage | undefined =
          targetLang === 'en-US' || targetLang === 'gu-IN' || targetLang === 'hi-IN'
            ? targetLang
            : undefined;
        return {
          reply:
            cmd === 'open_settings'
              ? 'Opening App Settings.'
              : cmd === 'lock_app'
                ? 'Locking the app.'
                : cmd === 'new_chat'
                  ? 'Starting a new conversation.'
                  : 'Updated voice language.',
          action: {
            type: 'app_control',
            label:
              cmd === 'open_settings'
                ? 'Open Settings'
                : cmd === 'lock_app'
                  ? 'Lock App'
                  : cmd === 'new_chat'
                    ? 'New Chat'
                    : 'Switch Language',
            controlCommand: cmd,
            targetLanguage: validLang,
          },
        };
      }
      return null;
    }
    default:
      return null;
  }
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);

  // Fast built-in gzip compression + immutable asset caching (skips SSE stream endpoints)
  const immutableGzipCache = new Map<string, { body: Buffer; contentType: string }>();

  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    const isImmutableDep =
      req.url.startsWith('/node_modules/.vite/deps/') || req.url.startsWith('/assets/');
    if (isImmutableDep) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    } else if (
      req.url.startsWith('/src/assets/') ||
      req.url.startsWith('/pwa-') ||
      req.url === '/apple-touch-icon.png' ||
      req.url === '/icon.svg'
    ) {
      res.setHeader('Cache-Control', 'public, max-age=86400');
    }

    const acceptEncoding = String(req.headers['accept-encoding'] ?? '');
    if (
      req.method !== 'GET' ||
      req.path.startsWith('/api/') ||
      !acceptEncoding.includes('gzip')
    ) {
      next();
      return;
    }

    if (isImmutableDep) {
      const cached = immutableGzipCache.get(req.url);
      if (cached) {
        if (cached.contentType) {
          res.setHeader('Content-Type', cached.contentType);
        }
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Length', String(cached.body.length));
        res.end(cached.body);
        return;
      }
    }

    const originalEnd = res.end.bind(res);
    const originalWrite = res.write.bind(res);
    const chunks: Buffer[] = [];
    let shouldCompress: boolean | null = null;

    const checkCompressible = () => {
      if (shouldCompress !== null) return shouldCompress;
      if (res.headersSent || res.statusCode < 200 || res.statusCode >= 300) {
        shouldCompress = false;
        return false;
      }
      const contentType = String(res.getHeader('Content-Type') ?? '');
      const alreadyEncoded = Boolean(res.getHeader('Content-Encoding'));
      shouldCompress =
        !alreadyEncoded &&
        /(?:javascript|text\/|json|svg|xml|css)/i.test(contentType) &&
        !contentType.includes('text/event-stream');
      return shouldCompress;
    };

    res.write = ((chunk: unknown, encoding?: BufferEncoding | (() => void), cb?: () => void) => {
      if (checkCompressible()) {
        if (chunk) {
          chunks.push(
            Buffer.isBuffer(chunk)
              ? chunk
              : Buffer.from(String(chunk), typeof encoding === 'string' ? encoding : 'utf8')
          );
        }
        if (typeof encoding === 'function') encoding();
        else if (typeof cb === 'function') cb();
        return true;
      }
      return originalWrite(chunk as never, encoding as never, cb as never);
    }) as Response['write'];

    res.end = ((chunk?: unknown, encoding?: BufferEncoding | (() => void), cb?: () => void) => {
      if (checkCompressible()) {
        if (chunk && typeof chunk !== 'function') {
          chunks.push(
            Buffer.isBuffer(chunk)
              ? chunk
              : Buffer.from(String(chunk), typeof encoding === 'string' ? encoding : 'utf8')
          );
        }
        const rawBody = Buffer.concat(chunks);
        if (rawBody.length >= 1024) {
          const compressed = zlib.gzipSync(rawBody, { level: isImmutableDep ? 6 : 2 });
          if (isImmutableDep && immutableGzipCache.size < 40) {
            immutableGzipCache.set(req.url, {
              body: compressed,
              contentType: String(res.getHeader('Content-Type') ?? ''),
            });
          }
          res.removeHeader('Content-Length');
          res.setHeader('Content-Encoding', 'gzip');
          res.setHeader('Vary', 'Accept-Encoding');
          res.setHeader('Content-Length', String(compressed.length));
          return originalEnd(compressed, typeof encoding === 'function' ? encoding : cb);
        }
        return originalEnd(rawBody, typeof encoding === 'function' ? encoding : cb);
      }
      return originalEnd(chunk as never, encoding as never, cb as never);
    }) as Response['end'];

    next();
  });

  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      version: '2026.12.24',
      uptimeSec: Math.round(process.uptime()),
      timestamp: Date.now(),
    });
  });

  // WhatsApp Business Cloud API Background Auto-Sender (server-side secrets only)
  const whatsAppJobStore = new WhatsAppJobStore(process.cwd());

  app.get('/api/whatsapp/status', (_req: Request, res: Response) => {
    const config = getWhatsAppCloudConfig();
    res.json({ status: summarizeWhatsAppQueue(whatsAppJobStore.listJobs(), config) });
  });

  app.get('/api/whatsapp/jobs', (_req: Request, res: Response) => {
    const config = getWhatsAppCloudConfig();
    res.json({
      jobs: whatsAppJobStore.listJobs(),
      status: summarizeWhatsAppQueue(whatsAppJobStore.listJobs(), config),
    });
  });

  app.post('/api/whatsapp/jobs', async (req: Request, res: Response) => {
    const config = getWhatsAppCloudConfig();
    if (!config.configured) {
      res.status(503).json({
        error: `WhatsApp Business Cloud API is not configured yet. Add ${config.missingVars.join(' and ')} in Settings → Secrets.`,
        configured: false,
        missingVars: config.missingVars,
      });
      return;
    }

    const validation = validateCreateWhatsAppJobInput((req.body ?? {}) as Record<string, unknown>);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const job = whatsAppJobStore.upsertJob(validation.value);
    if (job.scheduledFor <= Date.now()) {
      await whatsAppJobStore.processDueJobs(config, Date.now());
    }
    const latest = whatsAppJobStore.getJob(job.id) ?? job;
    res.status(201).json({
      job: latest,
      status: summarizeWhatsAppQueue(whatsAppJobStore.listJobs(), config),
    });
  });

  app.post('/api/whatsapp/jobs/:id/retry', async (req: Request, res: Response) => {
    const config = getWhatsAppCloudConfig();
    if (!config.configured) {
      res.status(503).json({
        error: `WhatsApp Business Cloud API is not configured yet. Add ${config.missingVars.join(' and ')} in Settings → Secrets.`,
      });
      return;
    }
    const id = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const retried = id ? whatsAppJobStore.retryJob(id) : null;
    if (!retried) {
      res.status(404).json({ error: 'Scheduled WhatsApp job not found or already sent.' });
      return;
    }
    await whatsAppJobStore.processDueJobs(config, Date.now());
    const latest = whatsAppJobStore.getJob(id) ?? retried;
    res.json({
      job: latest,
      status: summarizeWhatsAppQueue(whatsAppJobStore.listJobs(), config),
    });
  });

  app.delete('/api/whatsapp/jobs/:id', (req: Request, res: Response) => {
    const id = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const ok = id ? whatsAppJobStore.cancelJob(id) : false;
    if (!ok) {
      res.status(404).json({ error: 'Scheduled WhatsApp job not found or already sent.' });
      return;
    }
    const config = getWhatsAppCloudConfig();
    res.json({ ok: true, status: summarizeWhatsAppQueue(whatsAppJobStore.listJobs(), config) });
  });

  // Protected endpoint for external 24/7 cron schedulers (Cloud Scheduler, etc.)
  app.post('/api/whatsapp/process-due', async (req: Request, res: Response) => {
    const config = getWhatsAppCloudConfig();
    if (!config.cronSecret) {
      res.status(503).json({
        error: 'SCHEDULER_CRON_SECRET is not set on the server. Add it in Settings → Secrets to enable external cron triggers.',
      });
      return;
    }
    const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined;
    if (!verifyCronBearerToken(authHeader, config.cronSecret)) {
      res.status(401).json({ error: 'Unauthorized cron trigger.' });
      return;
    }
    if (!config.configured) {
      res.status(503).json({
        error: `WhatsApp Cloud API missing secrets: ${config.missingVars.join(', ')}`,
      });
      return;
    }
    const result = await whatsAppJobStore.processDueJobs(config, Date.now());
    res.json({ ok: true, ...result });
  });

  const waWorkerInterval = setInterval(() => {
    const config = getWhatsAppCloudConfig();
    if (!config.configured) return;
    void whatsAppJobStore.processDueJobs(config, Date.now());
  }, 15_000);
  waWorkerInterval.unref?.();

  app.post('/api/site/fetch', async (req: Request, res: Response) => {
    const body = req.body as { url?: unknown; refresh?: unknown };
    const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
    const forceRefresh = body.refresh === true;

    if (!rawUrl) {
      res.status(400).json({ error: 'Please enter a website URL.' });
      return;
    }

    try {
      const site = await fetchSafeSitePage(rawUrl, forceRefresh);
      res.json({ site });
    } catch (error) {
      if (error instanceof SiteFetchError) {
        res.status(error.status).json({ error: error.message });
        return;
      }
      res.status(502).json({ error: 'Could not read that website right now.' });
    }
  });

  app.post('/api/site/agent', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    const body = req.body as {
      message?: unknown;
      activeSiteUrl?: unknown;
      userPastedText?: unknown;
      userPastedTitle?: unknown;
      history?: unknown;
      language?: unknown;
      appName?: unknown;
    };

    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (!message) {
      res.status(400).json({ error: 'Please tell me what to do on this website.' });
      return;
    }
    if (message.length > 4000) {
      res.status(400).json({ error: 'Request is too long.' });
      return;
    }

    const rawLang = typeof body.language === 'string' ? body.language : 'en-US';
    const language: VoiceLanguage =
      rawLang === 'gu-IN' || rawLang === 'hi-IN' ? rawLang : 'en-US';
    const appName =
      typeof body.appName === 'string' && body.appName.trim()
        ? body.appName.trim().slice(0, 40)
        : 'MR SOLANKI AI';

    const messageUrl = extractUrlFromMessage(message);
    const rawActiveUrl =
      typeof body.activeSiteUrl === 'string' ? body.activeSiteUrl.trim() : '';
    const activeCheck = rawActiveUrl ? normalizeAndValidatePublicUrl(rawActiveUrl) : null;
    const messageCheck = messageUrl ? normalizeAndValidatePublicUrl(messageUrl) : null;

    if (messageUrl && messageCheck && !messageCheck.ok) {
      res.status(400).json({ error: messageCheck.error });
      return;
    }
    if (!messageUrl && rawActiveUrl && activeCheck && !activeCheck.ok) {
      res.status(400).json({ error: activeCheck.error });
      return;
    }

    const initialUrl =
      (messageCheck?.ok ? messageCheck.url : null) ||
      (activeCheck?.ok ? activeCheck.url : null);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const writeEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    const actionLog: SiteActionStep[] = [];
    const visitedPages: SitePageData[] = [];
    const collectedSources: LiveSource[] = [];
    let currentPage: SitePageData | null = null;
    let formDraft: SiteFormDraft | null = null;
    const deadlineMs = Date.now() + 24_000;

    const pushStep = (step: SiteActionStep, statusText?: string) => {
      actionLog.push(step);
      writeEvent({
        siteActionLog: actionLog.slice(-10),
        ...(statusText ? { status: statusText } : {}),
      });
    };

    const registerVisitedPage = (page: SitePageData) => {
      currentPage = page;
      if (!visitedPages.some((p) => p.url === page.url)) {
        visitedPages.push(page);
      }
      if (!collectedSources.some((s) => s.url === page.url)) {
        collectedSources.push({
          title: page.title || page.hostname,
          url: page.url,
          source: page.hostname,
        });
      }
      writeEvent({
        activeSite: toActiveSiteSummary(page),
        sitePage: page,
        openBrowser: true,
        sources: collectedSources.slice(0, 6),
      });
    };

    const executeWebTool = async (
      name: string,
      args: Record<string, unknown>
    ): Promise<Record<string, unknown>> => {
      if (Date.now() > deadlineMs) {
        return { error: 'Time budget reached. Summarize what you already gathered.' };
      }

      try {
        if (name === 'web_navigate') {
          const targetUrl = typeof args.url === 'string' ? args.url.trim() : '';
          if (!targetUrl) return { error: 'URL is required.' };
          const check = normalizeAndValidatePublicUrl(targetUrl);
          if (!check.ok) return { error: check.error };
          if (currentPage && currentPage.url === check.url) {
            return {
              ok: true,
              note: 'This exact page is already open. Use web_search_site or web_search_web instead of opening it again.',
              page: summarizePageForTool(currentPage),
            };
          }
          writeEvent({ status: `Opening ${check.hostname}...` });
          const next = await fetchSafeSitePage(check.url);
          if (
            !currentPage ||
            currentPage.isFallback ||
            !next.isFallback ||
            next.wordCount >= 40
          ) {
            registerVisitedPage(next);
          }
          pushStep({
            action: 'opened',
            label: next.title || next.hostname,
            url: next.url,
            detail: `${next.wordCount} words`,
          });
          return { ok: true, page: summarizePageForTool(next) };
        }

        if (name === 'web_search_site') {
          const query = typeof args.query === 'string' ? args.query.trim() : '';
          if (!query) return { error: 'Search query is required.' };
          const hostLabel = currentPage?.hostname || 'website';
          writeEvent({ status: `Searching "${query}" on ${hostLabel}...` });

          if (currentPage) {
            const targetSearchUrl = await resolvePageSearchTargetUrl(currentPage, query);
            if (targetSearchUrl) {
              const searched = await fetchSafeSitePage(targetSearchUrl);
              if (!searched.isFallback || searched.wordCount >= 40) {
                registerVisitedPage(searched);
                pushStep({
                  action: 'searched',
                  label: `"${query}"`,
                  url: searched.url,
                  detail: `${searched.wordCount} words`,
                });
                return { ok: true, mode: 'direct_site_search', page: summarizePageForTool(searched) };
              }
            }
          }

          // Fallback: site-scoped live public search when direct search is blocked or missing
          const scopedQuery = currentPage
            ? buildDuckDuckGoSiteQuery(currentPage.hostname, query)
            : query;
          const live = await withTimeout(gatherLiveContext(scopedQuery, language), 5000);
          for (const src of live.sources) {
            if (!collectedSources.some((s) => s.url === src.url)) {
              collectedSources.push(src);
            }
          }
          writeEvent({ sources: collectedSources.slice(0, 6) });
          pushStep({
            action: 'searched',
            label: `"${query}"`,
            detail: `${live.sources.length} live results`,
          });

          // Auto-open the top matching public URL if it's on the target site and we have time
          const topSrc = live.sources.find((s) => /^https?:\/\//i.test(s.url));
          if (topSrc && Date.now() + 3000 < deadlineMs) {
            try {
              const opened = await fetchSafeSitePage(topSrc.url);
              if (!opened.isFallback && opened.wordCount >= 50) {
                registerVisitedPage(opened);
                pushStep({
                  action: 'read',
                  label: opened.title || opened.hostname,
                  url: opened.url,
                  detail: `${opened.wordCount} words`,
                });
                return {
                  ok: true,
                  mode: 'site_scoped_and_opened',
                  searchSummary: live.contextText.slice(0, 2000),
                  page: summarizePageForTool(opened),
                };
              }
            } catch {
              // Keep live search results even if top URL blocks reading
            }
          }

          return {
            ok: true,
            mode: 'site_scoped_web_search',
            results: live.contextText.slice(0, 4500),
            links: live.sources.slice(0, 8),
          };
        }

        if (name === 'web_click_link') {
          const target = typeof args.target === 'string' ? args.target.trim() : '';
          if (!target) return { error: 'Link label or URL is required.' };
          if (!currentPage) return { error: 'No website is open yet. Call web_navigate first.' };

          const matched = resolveLinkFromPage(currentPage.links, target);
          const urlToOpen = matched?.url || (normalizeAndValidatePublicUrl(target).ok ? target : '');
          if (!urlToOpen) {
            return {
              error: `Could not find a link matching "${target}" on the current page.`,
              availableLinks: currentPage.links.slice(0, 12).map((l) => l.text),
            };
          }

          const check = normalizeAndValidatePublicUrl(urlToOpen);
          if (!check.ok) return { error: check.error };

          const clickLabel = matched?.text || check.hostname;
          writeEvent({ status: `Opening "${clickLabel}"...` });
          const next = await fetchSafeSitePage(check.url);
          const keepCurrentRich =
            Boolean(currentPage && !currentPage.isFallback && currentPage.wordCount >= 50) &&
            Boolean(next.isFallback && next.wordCount < 40);
          if (!keepCurrentRich) {
            registerVisitedPage(next);
          }
          pushStep({
            action: 'clicked',
            label: clickLabel.slice(0, 50),
            url: next.url,
            detail: `${next.wordCount} words`,
          });
          return keepCurrentRich
            ? {
                ok: true,
                note: 'Clicked page requires JavaScript; keeping previous rich page open in browser. Use web_search_web for extra live details.',
                page: summarizePageForTool(next),
              }
            : { ok: true, page: summarizePageForTool(next) };
        }

        if (name === 'web_extract_data') {
          const focus = typeof args.focus === 'string' ? args.focus.trim() : 'key details';
          if (!currentPage) return { error: 'No page open to extract from.' };
          writeEvent({ status: `Extracting ${focus}...` });
          const highlights = extractStructuredHighlights(currentPage);
          const comparedCount = visitedPages.length;
          pushStep({
            action: comparedCount >= 2 ? 'compared' : 'extracted',
            label: focus.slice(0, 45),
            url: currentPage.url,
            detail:
              comparedCount >= 2
                ? `${comparedCount} pages analyzed`
                : `${highlights.prices.length} prices · ${highlights.phones.length + highlights.emails.length} contacts`,
          });
          return {
            ok: true,
            currentPage: {
              url: currentPage.url,
              title: currentPage.title,
              headings: currentPage.headings.slice(0, 15),
              highlights,
              textSnippet: currentPage.textContent.slice(0, 5500),
            },
            visitedPagesCount: comparedCount,
          };
        }

        if (name === 'web_search_web') {
          const query = typeof args.query === 'string' ? args.query.trim() : '';
          if (!query) return { error: 'Query is required.' };
          writeEvent({ status: `Searching live web: "${query}"...` });
          const live = await withTimeout(gatherLiveContext(query, language), 5000);
          for (const src of live.sources) {
            if (!collectedSources.some((s) => s.url === src.url)) {
              collectedSources.push(src);
            }
          }
          writeEvent({ sources: collectedSources.slice(0, 6) });
          pushStep({
            action: 'searched',
            label: query.slice(0, 45),
            detail: `${live.sources.length} web results`,
          });
          return {
            ok: true,
            results: live.contextText.slice(0, 4500),
            sources: live.sources.slice(0, 6),
          };
        }

        if (name === 'web_prepare_form_draft') {
          const rawJson = typeof args.fields_json === 'string' ? args.fields_json : '[]';
          const note =
            typeof args.note === 'string' && args.note.trim()
              ? args.note.trim().slice(0, 220)
              : 'Review and copy each field into the site. Login, OTP, and final Submit always stay with you.';
          let parsedFields: Array<{
            name?: unknown;
            label?: unknown;
            value?: unknown;
            type?: unknown;
          }> = [];
          try {
            const candidate = JSON.parse(rawJson);
            if (Array.isArray(candidate)) parsedFields = candidate;
          } catch {
            return { error: 'fields_json must be a valid JSON array.' };
          }
          const safeFields = sanitizeFormDraftFields(parsedFields, currentPage?.formFields);
          if (safeFields.length === 0) {
            return {
              ok: false,
              error:
                'No non-sensitive form fields were provided. Passwords, OTPs, PINs, and payment fields cannot be auto-filled.',
            };
          }
          formDraft = {
            fields: safeFields,
            note,
            pageUrl: currentPage?.url || '',
          };
          writeEvent({ formDraft });
          pushStep({
            action: 'filled',
            label: `${safeFields.length} fields drafted`,
            url: currentPage?.url,
            detail: 'Ready to review & copy',
          });
          return { ok: true, draftedFields: safeFields, note };
        }

        return { error: `Unknown tool: ${name}` };
      } catch (err) {
        const msg = err instanceof SiteFetchError ? err.message : 'Tool action failed on that site.';
        return { error: msg };
      }
    };

    try {
      const userPastedText =
        typeof body.userPastedText === 'string' ? body.userPastedText.trim().slice(0, 14_000) : '';
      const userPastedTitle =
        typeof body.userPastedTitle === 'string' ? body.userPastedTitle.trim().slice(0, 120) : '';

      // Step 1: Open the target website immediately (or use user's pasted software screen data directly)
      if (initialUrl && userPastedText && (!messageUrl || (activeCheck?.ok && messageCheck?.ok && messageCheck.url === activeCheck.url))) {
        const host = new URL(initialUrl).hostname.replace(/^www\./, '');
        const basePage: SitePageData = {
          url: initialUrl,
          hostname: host,
          title: userPastedTitle || host,
          description: '',
          headings: [],
          contacts: { phones: [], emails: [] },
          formFields: [],
          textContent: '',
          wordCount: 0,
          links: [],
          fetchedAt: Date.now(),
        };
        const pastedPage = mergeUserPastedSiteData(basePage, userPastedText);
        registerVisitedPage(pastedPage);
        pushStep({
          action: 'read',
          label: `Pasted data (${pastedPage.wordCount} words)`,
          url: pastedPage.url,
          detail: 'Working directly on your pasted screen text',
        });
      } else if (initialUrl) {
        writeEvent({ status: `Opening ${new URL(initialUrl).hostname}...` });
        try {
          const initialPage = await fetchSafeSitePage(initialUrl);
          registerVisitedPage(initialPage);
          pushStep({
            action: 'opened',
            label: initialPage.title || initialPage.hostname,
            url: initialPage.url,
            detail: `${initialPage.wordCount} words`,
          });
        } catch (err) {
          if (err instanceof SiteFetchError && err.status === 400) {
            writeEvent({ error: err.message });
            res.end();
            return;
          }
          pushStep({
            action: 'notice',
            label: 'Site slow, using live web lookup',
          });
        }
      }

      const rawHistory = Array.isArray(body.history) ? body.history : [];
      const historyContents: Content[] = [];
      for (const item of rawHistory.slice(-4)) {
        if (!item || typeof item !== 'object') continue;
        const entry = item as Partial<IncomingHistoryItem>;
        if (
          (entry.role === 'user' || entry.role === 'assistant') &&
          typeof entry.content === 'string' &&
          entry.content.trim().length > 0
        ) {
          historyContents.push({
            role: entry.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: entry.content.trim().slice(0, 1200) }],
          });
        }
      }

      const initialPageBrief = currentPage
        ? `CURRENTLY OPEN WEBSITE SNAPSHOT:\n${JSON.stringify(summarizePageForTool(currentPage))}`
        : 'No website is open yet. Use web_navigate or web_search_web if needed.';

      const systemInstruction = [
        `You are ${appName}, an AUTONOMOUS LIVE WEB WORK AGENT. Do NOT just tell the user what to click — actually DO THE WORK yourself using the web_* tools!`,
        buildLanguageDirective(language),
        'WORKFLOW RULES:',
        '1. If the open page has isUserPasted: true, work DIRECTLY on that pasted data immediately (summaries, totals, calculations, Gujarati/Hindi translations, WhatsApp message drafts, bullet lists, anomaly checks, comparisons) without overwriting it with a blank fetch.',
        '2. If the open site is a login-protected software portal (isLoginPortal: true) and not user-pasted, be 100% honest right away: name the app/site clearly (using its real title), explain that it requires private sign-in and blocks direct access, remind them never to share passwords here, and guide them clearly to tap "Open Directly" to sign in and "Paste Data" inside the Live Browser to paste any report, customer list, or bill for instant AI work (plus answer anything publicly available).',
        '3. If the user asks to search inside a public site, find something, check news/prices/contacts/details, or click a section, CALL the matching tool right now (web_search_site, web_click_link, web_extract_data, web_navigate, web_search_web).',
        '4. You can chain up to 4 tool steps (e.g., search inside the site → open top result link → extract prices/contacts/details → compare). Never call web_navigate on the exact same URL twice.',
        '5. If the open site is a JS-only/limited public page (isFallback: true and not isLoginPortal), immediately call web_search_site or web_search_web to complete the task with real live facts.',
        '6. If the user asks to fill/prepare a form with details they gave you (name, phone, email, city, message, etc.), call web_prepare_form_draft with non-sensitive fields only. NEVER ask for or auto-fill passwords, OTPs, PINs, card numbers, or payment credentials; politely tell the user those secure steps stay directly with them (never echo raw password strings back).',
        '7. After finishing your tool work, give a crisp, complete answer with exact facts, numbers, prices, contacts, headlines, and what actions you completed. NEVER mention internal terms like "bot-block", "scrape", or "scraping", NEVER say "please wait while I search", and strictly stick to ONE clean language without mixing Hindi words into Gujarati replies.',
      ].join(' ');

      const conversationContents: Content[] = [
        ...historyContents,
        {
          role: 'user',
          parts: [{ text: `${initialPageBrief}\n\nUSER TASK: ${message}` }],
        },
      ];

      let finalReply = '';

      if (ai) {
        const MAX_TOOL_ROUNDS = 4;
        for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
          if (Date.now() > deadlineMs) break;

          let response = null;
          for (const modelName of getOrderedHealthyModels()) {
            try {
              const thinkingConfig = buildThinkingConfig(modelName);
              response = await withTimeout(
                ai.models.generateContent({
                  model: modelName,
                  contents: conversationContents,
                  config: {
                    systemInstruction,
                    ...(thinkingConfig ? { thinkingConfig } : {}),
                    tools: [{ functionDeclarations: SITE_AGENT_FUNCTION_DECLARATIONS }],
                  },
                }),
                8500
              );
              modelCooldownUntil.delete(modelName);
              break;
            } catch (err) {
              const status = getErrorStatus(err);
              if (status === 403) break;
              markModelOverloaded(modelName, status);
            }
          }

          if (!response) break;

          const calls = response.functionCalls ?? [];
          if (calls.length === 0) {
            finalReply = (response.text ?? '').trim();
            break;
          }

          const modelContent = response.candidates?.[0]?.content;
          if (modelContent) {
            conversationContents.push(modelContent);
          } else {
            conversationContents.push({
              role: 'model',
              parts: calls.map((c) => ({ functionCall: c })),
            });
          }

          const responseParts: Array<{ functionResponse: { name: string; response: Record<string, unknown> } }> = [];
          for (const call of calls.slice(0, 2)) {
            if (!call.name) continue;
            const toolResult = await executeWebTool(
              call.name,
              (call.args ?? {}) as Record<string, unknown>
            );
            responseParts.push({
              functionResponse: {
                name: call.name,
                response: toolResult,
              },
            });
          }

          if (responseParts.length > 0) {
            conversationContents.push({
              role: 'user',
              parts: responseParts,
            });
          }
        }

        // If we hit round cap without final prose, ask once without tools for a crisp summary
        if (!finalReply && Date.now() < deadlineMs) {
          writeEvent({ status: 'Preparing final result...' });
          for (const modelName of getOrderedHealthyModels()) {
            try {
              const thinkingConfig = buildThinkingConfig(modelName);
              const finalRes = await withTimeout(
                ai.models.generateContent({
                  model: modelName,
                  contents: conversationContents,
                  config: {
                    systemInstruction:
                      `${systemInstruction} Provide the final concise answer now based on all tool results gathered above. Do not call any more tools.`,
                    ...(thinkingConfig ? { thinkingConfig } : {}),
                  },
                }),
                6000
              );
              finalReply = (finalRes.text ?? '').trim();
              if (finalReply) break;
            } catch (err) {
              markModelOverloaded(modelName, getErrorStatus(err));
            }
          }
        }
      }

      // Deterministic live-work fallback if Gemini was busy/rate-limited
      const getCurrentPage = (): SitePageData | null => currentPage;
      if (!finalReply) {
        const searchQuery = extractSiteSearchQuery(message);
        const beforePage = getCurrentPage();
        if (searchQuery && beforePage) {
          await executeWebTool('web_search_site', { query: searchQuery });
        } else if (beforePage) {
          const sub = findRelevantSubpageUrl(
            beforePage.links,
            message,
            beforePage.hostname
          );
          if (sub && sub.url !== beforePage.url) {
            await executeWebTool('web_click_link', { target: sub.url });
          }
        }

        const pageNow = getCurrentPage();
        if (pageNow) {
          const hl = extractStructuredHighlights(pageNow);
          const lines: string[] = [
            `**${pageNow.title}** (${pageNow.hostname})`,
          ];
          if (hl.prices.length > 0) lines.push(`Prices found: ${hl.prices.slice(0, 6).join(', ')}`);
          if (hl.phones.length > 0) lines.push(`Phones: ${hl.phones.join(', ')}`);
          if (hl.emails.length > 0) lines.push(`Emails: ${hl.emails.join(', ')}`);
          if (pageNow.headings.length > 0) {
            lines.push(`Main sections: ${pageNow.headings.slice(0, 5).join(' • ')}`);
          }
          if (hl.keyLines.length > 0) {
            lines.push(hl.keyLines.slice(0, 4).map((l) => `- ${l}`).join('\n'));
          } else if (pageNow.textContent) {
            lines.push(pageNow.textContent.slice(0, 700));
          }
          finalReply = lines.join('\n');
        } else {
          finalReply = 'Could not reach that website right now. Please check the link and try again.';
        }
      }

      writeEvent({
        delta: finalReply,
        ...(formDraft ? { formDraft } : {}),
        siteActionLog: actionLog.slice(-10),
        sources: collectedSources.slice(0, 6),
        done: true,
      });
      res.end();
    } catch (error) {
      const msg =
        error instanceof SiteFetchError
          ? error.message
          : 'Temporary issue while working on that website. Please try again.';
      writeEvent({ error: msg });
      res.end();
    }
  });

  function parseChatRequestPayload(req: Request) {
    const body = req.body as {
      message?: unknown;
      history?: unknown;
      language?: unknown;
      appName?: unknown;
      contacts?: unknown;
      activeSiteUrl?: unknown;
      sheetContext?: unknown;
      workspaceContext?: unknown;
    };

    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (!message) {
      return { ok: false, errorStatus: 400, error: 'Message text is required.' } as const;
    }
    if (message.length > 8000) {
      return {
        ok: false,
        errorStatus: 400,
        error: 'Message is too long. Please keep prompts under 8,000 characters.',
      } as const;
    }

    const rawLang = typeof body.language === 'string' ? body.language : 'en-US';
    const language: VoiceLanguage =
      rawLang === 'gu-IN' || rawLang === 'hi-IN' ? rawLang : 'en-US';

    const appName =
      typeof body.appName === 'string' && body.appName.trim()
        ? body.appName.trim().slice(0, 40)
        : 'MR SOLANKI AI';

    const safeContacts: SavedContact[] = Array.isArray(body.contacts)
      ? body.contacts
          .filter(
            (c): c is SavedContact =>
              Boolean(c) &&
              typeof c === 'object' &&
              typeof (c as SavedContact).name === 'string' &&
              typeof (c as SavedContact).phone === 'string'
          )
          .slice(0, 30)
      : [];

    const rawHistory = Array.isArray(body.history) ? body.history : [];
    const safeHistory: Content[] = [];
    for (const item of rawHistory.slice(-8)) {
      if (!item || typeof item !== 'object') continue;
      const entry = item as Partial<IncomingHistoryItem>;
      if (
        (entry.role === 'user' || entry.role === 'assistant') &&
        typeof entry.content === 'string' &&
        entry.content.trim().length > 0
      ) {
        safeHistory.push({
          role: entry.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: entry.content.trim().slice(0, 2000) }],
        });
      }
    }

    const contents: Content[] = [
      ...safeHistory,
      { role: 'user', parts: [{ text: message }] },
    ];

    const contactHint =
      safeContacts.length > 0
        ? `Contacts: ${safeContacts.map((c) => `${c.name} (${c.phone})`).join(', ')}.`
        : '';

    const messageSiteUrl = extractUrlFromMessage(message);
    const rawActiveSiteUrl =
      typeof body.activeSiteUrl === 'string' ? body.activeSiteUrl.trim() : '';
    const activeSiteCheck = rawActiveSiteUrl
      ? normalizeAndValidatePublicUrl(rawActiveSiteUrl)
      : null;
    const targetSiteUrl = messageSiteUrl || (activeSiteCheck?.ok ? activeSiteCheck.url : null);
    const hasSiteTarget = Boolean(targetSiteUrl);

    const rawSheetContext =
      typeof body.sheetContext === 'string' ? body.sheetContext.trim().slice(0, 16000) : '';
    const hasSheetContext = rawSheetContext.length > 0;
    const rawWorkspaceContext =
      typeof body.workspaceContext === 'string'
        ? body.workspaceContext.trim().slice(0, 12000)
        : '';
    const hasWorkspaceContext = rawWorkspaceContext.length > 0;

    const includeTools = hasSiteTarget || hasSheetContext
      ? STRICT_DEVICE_ACTION_HINT.test(message)
      : mightBeActionRequest(message);

    const systemInstruction = [
      `You are ${appName}, an ACTION-FIRST LIVE WORKER voice AI assistant with direct real-time internet data, Website Workspace reading, and automatic Excel/CSV file creation.`,
      buildLanguageDirective(language),
      'ACTION-FIRST DO-THE-WORK RULE: Whenever the user asks you to CREATE, MAKE, BUILD, PREPARE, or SAVE any sheet, Excel file, CSV, bill, register, budget, expense tracker, salary sheet, attendance sheet, student marksheet, customer list, price list, or report — DO NOT just explain steps or tell them to copy into Excel! Actually DO THE WORK right now and append EXACTLY ONE fenced code block at the end of your reply:\n```create-file\n{"fileName":"expense-sheet.xlsx","sheetName":"Sheet1","headers":["Col1","Col2","Col3"],"rows":[["val1","val2","val3"]],"summary":"Short description"}\n```\nPopulate real, complete headers and rows matching everything the user mentioned (plus sensible starter rows/formulas-free calculated totals if they asked for a sample or totals). Tell them concisely that the file has been created, saved locally, and is ready to download or edit right below.',
      'CRITICAL LIVE ANSWER RULE: Real-time live data fetched right now will be provided below under "LIVE DATA CONTEXT". Answer every question DIRECTLY right now with the exact live facts, figures, or newest headlines provided below. NEVER say "please wait while I search", "I need to look it up", or tell the user to search Google or open another app. If an exact numeric rate is missing from the headlines, clearly report what the newest headline says and state honestly that the exact number is not available in the headline right now.',
      hasSiteTarget
        ? 'WEBSITE WORKSPACE RULE: The user has connected a live website below under "ACTIVE WEBSITE WORKSPACE". Work directly on that site\'s live content (summarize, extract prices/contacts/details/lists/tables, translate, answer questions, draft replies/emails/messages). Never deflect to Google. If the user asks for an action requiring private login/password, OTP, or payment, politely explain that they should complete that secure step directly on the open website.'
        : '',
      hasSheetContext
        ? 'ACTIVE SPREADSHEET WORKSPACE RULE: The user has loaded a Google Sheet or local Excel/CSV file below under "ACTIVE GOOGLE SHEET" (check the "Source:" line if present). Answer questions, compute exact totals/averages/counts, filter/search rows, and summarize trends directly from the loaded rows in the user\'s language (never invent missing rows). If the source is a Local Excel/CSV file, never claim changes are saved to Google Sheets — edits save locally on device and can be downloaded anytime as .xlsx or .csv. Whenever the user asks to ADD rows, UPDATE/EDIT cells, or CLEAR cells in the currently open file, write a brief friendly confirmation prompt and append EXACTLY ONE fenced code block at the end of your reply:\n```sheet-action\n{"operation":"append_rows","tabName":"<ExactActiveTabName>","values":[["col1","col2"]],"summary":"Short description"}\n```\nSupported operations: "append_rows" (values: 2D array), "update_range" (range like "B2" or "A2:C2" and values: 2D array), "clear_range" (range like "B2:C5"). If the user explicitly asks for a BRAND NEW separate file/sheet instead of editing the open one, use ```create-file.'
        : '',
      hasWorkspaceContext
        ? 'GOOGLE WORKSPACE LIVE CONTEXT RULE: Real Gmail emails, Google Drive files, and/or Google Calendar events fetched live with the user\'s permission are provided below under "GOOGLE WORKSPACE CONTEXT". Answer directly using only those real items in the user\'s language; never invent missing emails, files, or meetings.'
        : '',
      'Only call search_web if the user explicitly asks to open Google search. For all questions (gold/silver/petrol price, weather, cricket score, news, currency, crypto, dates, facts), answer directly in the chat.',
      includeTools
        ? 'For explicit device actions (open apps or websites, calls, WhatsApp/SMS/email, play YouTube, maps, timers, notes, app settings), ALWAYS invoke the matching function tool (e.g. open_app) instead of only pasting a URL link in text.'
        : '',
      includeTools ? contactHint : '',
      'Keep replies concise, accurate, direct, and easy to speak aloud. Compare dates against Current Live Date & Time: ALWAYS prefer today\'s/newest figure and ignore outdated dates from previous weeks or months.',
    ]
      .filter(Boolean)
      .join(' ');

    return {
      ok: true,
      message,
      contents,
      systemInstruction,
      safeContacts,
      language,
      includeTools,
      targetSiteUrl,
      messageHadExplicitUrl: Boolean(messageSiteUrl),
      sheetContext: rawSheetContext,
      workspaceContext: rawWorkspaceContext,
    } as const;
  }

  async function resolveRequestContext(parsed: {
    message: string;
    language: VoiceLanguage;
    includeTools: boolean;
    targetSiteUrl: string | null;
    messageHadExplicitUrl: boolean;
    sheetContext?: string;
    workspaceContext?: string;
  }): Promise<{
    contextBlocks: string[];
    sources: LiveSource[];
    activeSite?: ActiveSiteSummary;
    sitePage?: SitePageData;
    siteActionLog?: SiteActionStep[];
    openBrowser?: boolean;
  }> {
    const contextBlocks: string[] = [];
    const siteSources: LiveSource[] = [];
    const siteActionLog: SiteActionStep[] = [];
    let activeSite: ActiveSiteSummary | undefined;
    let finalSitePage: SitePageData | undefined;
    let openBrowser = false;

    const shouldGatherLive =
      !parsed.includeTools &&
      (!parsed.targetSiteUrl || LIVE_QUERY_WHEN_SITE_ACTIVE_HINT.test(parsed.message));

    const [siteResult, liveResult] = await Promise.allSettled([
      parsed.targetSiteUrl ? fetchSafeSitePage(parsed.targetSiteUrl) : Promise.resolve(null),
      shouldGatherLive
        ? gatherLiveContext(parsed.message, parsed.language)
        : Promise.resolve({ contextText: '', sources: [] as LiveSource[] }),
    ]);

    if (siteResult.status === 'fulfilled' && siteResult.value) {
      let currentPrimary = siteResult.value;
      let secondaryPage: SitePageData | null = null;
      siteActionLog.push({
        action: 'opened',
        label: currentPrimary.title || currentPrimary.hostname,
        url: currentPrimary.url,
      });

      const siteSearchQuery = extractSiteSearchQuery(parsed.message);
      const navRequested = wantsDirectWebOpen(parsed.message);

      if (siteSearchQuery) {
        let searchTargetUrl = buildSiteSearchUrl(
          currentPrimary.searchForm,
          siteSearchQuery,
          currentPrimary.url
        );

        if (currentPrimary.hostname.toLowerCase().endsWith('wikipedia.org')) {
          try {
            const origin = new URL(currentPrimary.url).origin;
            const apiUrl = `${origin}/w/api.php?action=opensearch&search=${encodeURIComponent(siteSearchQuery)}&limit=1&format=json`;
            await assertPublicDns(new URL(apiUrl).hostname);
            const wikiRes = await fetch(apiUrl, {
              headers: { 'User-Agent': 'MRSolankiAI/1.0 (https://example.com)' },
              signal: AbortSignal.timeout(3500),
            });
            if (wikiRes.ok) {
              const data = (await wikiRes.json()) as unknown;
              const urls = Array.isArray(data) && Array.isArray(data[3]) ? data[3] : [];
              const firstUrl = typeof urls[0] === 'string' ? urls[0] : '';
              const check = normalizeAndValidatePublicUrl(firstUrl);
              if (check.ok) {
                searchTargetUrl = check.url;
              }
            }
          } catch {
            const slug = encodeURIComponent(siteSearchQuery.trim().replace(/\s+/g, '_'));
            searchTargetUrl = `${new URL(currentPrimary.url).origin}/wiki/${slug}`;
          }
        }

        if (searchTargetUrl) {
          try {
            const searchedPage = await fetchSafeSitePage(searchTargetUrl);
            secondaryPage = currentPrimary;
            currentPrimary = searchedPage;
            siteActionLog.push({
              action: 'searched',
              label: `"${siteSearchQuery}"`,
              url: searchedPage.url,
            });
            openBrowser = true;
          } catch {
            // Keep primary page intact if site search rejects automation
          }
        }
      }

      if (!siteSearchQuery) {
        const subMatch = findRelevantSubpageUrl(
          currentPrimary.links,
          parsed.message,
          currentPrimary.hostname
        );
        if (subMatch && subMatch.url !== currentPrimary.url) {
          try {
            const nextPage = await fetchSafeSitePage(subMatch.url);
            if (navRequested) {
              secondaryPage = currentPrimary;
              currentPrimary = nextPage;
              openBrowser = true;
            } else {
              secondaryPage = nextPage;
            }
            siteActionLog.push({
              action: 'clicked',
              label: subMatch.label,
              url: nextPage.url,
            });
          } catch {
            // Proceed gracefully with the primary page content
          }
        }
      }

      if (parsed.messageHadExplicitUrl || navRequested) {
        openBrowser = true;
      }

      siteActionLog.push({
        action: 'extracted',
        label: `${currentPrimary.wordCount} words`,
      });

      finalSitePage = currentPrimary;
      activeSite = toActiveSiteSummary(currentPrimary);
      siteSources.push({
        title: currentPrimary.title,
        url: currentPrimary.url,
        source: currentPrimary.hostname,
      });
      if (secondaryPage && secondaryPage.url !== currentPrimary.url) {
        siteSources.push({
          title: secondaryPage.title,
          url: secondaryPage.url,
          source: `${secondaryPage.hostname} page`,
        });
      }

      contextBlocks.push(
        `=== ACTIVE WEBSITE WORKSPACE ===\n${buildSiteWorkspaceContext(currentPrimary, secondaryPage, siteActionLog)}\n=== END ACTIVE WEBSITE WORKSPACE ===`
      );
    } else if (parsed.targetSiteUrl && parsed.messageHadExplicitUrl) {
      const errMsg =
        siteResult.status === 'rejected' && siteResult.reason instanceof SiteFetchError
          ? siteResult.reason.message
          : 'This website could not be loaded automatically right now.';
      contextBlocks.push(
        `=== WEBSITE FETCH NOTICE ===\nRequested URL: ${parsed.targetSiteUrl}\nIssue: ${errMsg}\nPolitely tell the user in their language that the page blocked automatic reading or could not be opened right now, and offer to work immediately if they paste the page text or tap Open Site.\n=== END WEBSITE FETCH NOTICE ===`
      );
    }

    const liveSources =
      liveResult.status === 'fulfilled' ? liveResult.value.sources : ([] as LiveSource[]);
    if (liveResult.status === 'fulfilled' && liveResult.value.contextText) {
      contextBlocks.push(
        `=== LIVE DATA CONTEXT ===\n${liveResult.value.contextText}\n=== END LIVE DATA CONTEXT ===`
      );
    }

    if (parsed.sheetContext) {
      contextBlocks.push(
        `=== ACTIVE GOOGLE SHEET ===\n${parsed.sheetContext}\n=== END ACTIVE GOOGLE SHEET ===`
      );
    }

    if (parsed.workspaceContext) {
      contextBlocks.push(
        `=== GOOGLE WORKSPACE CONTEXT ===\n${parsed.workspaceContext}\n=== END GOOGLE WORKSPACE CONTEXT ===`
      );
    }

    return {
      contextBlocks,
      sources: mergeSources(siteSources, liveSources),
      activeSite,
      sitePage: finalSitePage,
      siteActionLog: siteActionLog.length > 0 ? siteActionLog : undefined,
      openBrowser,
    };
  }

  app.post('/api/chat/stream', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Please add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const parsed = parseChatRequestPayload(req);
    if (!parsed.ok) {
      res.status(parsed.errorStatus).json({ error: parsed.error });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const writeEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      // Pre-fetch connected website workspace + real-time live data in parallel
      // so Gemini answers directly with exact live site & internet results.
      const resolvedCtx = await resolveRequestContext(parsed);

      const finalSystemInstruction =
        resolvedCtx.contextBlocks.length > 0
          ? `${parsed.systemInstruction}\n\n${resolvedCtx.contextBlocks.join('\n\n')}`
          : parsed.systemInstruction;

      if (resolvedCtx.activeSite) {
        writeEvent({
          activeSite: resolvedCtx.activeSite,
          sitePage: resolvedCtx.sitePage,
          siteActionLog: resolvedCtx.siteActionLog,
          openBrowser: Boolean(resolvedCtx.openBrowser),
        });
      }
      if (resolvedCtx.sources.length > 0) {
        writeEvent({ sources: resolvedCtx.sources });
      }

      let result: { emittedText: string; emittedAction?: AssistantAction } | null = null;
      let lastError: unknown;
      let anyOutputWritten = false;

      const originalWriteEvent = writeEvent;
      const trackedWriteEvent = (payload: Record<string, unknown>) => {
        if ('delta' in payload || 'action' in payload) {
          anyOutputWritten = true;
        }
        originalWriteEvent(payload);
      };

      const runTrackedStream = async (modelName: string) => {
        const thinkingConfig = buildThinkingConfig(modelName);
        const stream = await withTimeout(
          ai.models.generateContentStream({
            model: modelName,
            contents: parsed.contents,
            config: {
              systemInstruction: finalSystemInstruction,
              ...(thinkingConfig ? { thinkingConfig } : {}),
              ...(parsed.includeTools
                ? { tools: [{ functionDeclarations: ASSISTANT_FUNCTION_DECLARATIONS }] }
                : {}),
            },
          }),
          5000
        );

        let emittedText = '';
        let emittedAction: AssistantAction | undefined;

        for await (const chunk of stream) {
          const firstCall = chunk.functionCalls?.[0];
          if (firstCall && firstCall.name && !emittedAction) {
            const mappedAction = mapFunctionCallToAction(
              firstCall.name,
              (firstCall.args ?? {}) as Record<string, unknown>,
              parsed.safeContacts,
              parsed.language
            );
            if (mappedAction) {
              emittedAction = mappedAction.action;
              trackedWriteEvent({
                action: mappedAction.action,
                fallbackReply: mappedAction.reply,
              });
            }
          }

          const piece = chunk.text ?? '';
          if (piece) {
            emittedText += piece;
            trackedWriteEvent({ delta: piece });
          }
        }

        return { emittedText, emittedAction };
      };

      for (const modelName of getOrderedHealthyModels()) {
        try {
          result = await runTrackedStream(modelName);
          modelCooldownUntil.delete(modelName);
          break;
        } catch (err: unknown) {
          lastError = err;
          const status = getErrorStatus(err);
          if (status === 403 || anyOutputWritten) {
            throw err;
          }
          markModelOverloaded(modelName, status);
        }
      }

      if (!result) {
        throw lastError ?? new Error('No Gemini model succeeded.');
      }

      if (!result.emittedText.trim() && !result.emittedAction) {
        writeEvent({ error: 'Gemini returned an empty response. Please try again.' });
      } else {
        writeEvent({ done: true });
      }
      res.end();
    } catch (error) {
      const mapped = mapGeminiError(error);
      writeEvent({ error: mapped.message });
      res.end();
    }
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Please add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const parsed = parseChatRequestPayload(req);
    if (!parsed.ok) {
      res.status(parsed.errorStatus).json({ error: parsed.error });
      return;
    }

    try {
      const resolvedCtx = await resolveRequestContext(parsed);

      const finalSystemInstruction =
        resolvedCtx.contextBlocks.length > 0
          ? `${parsed.systemInstruction}\n\n${resolvedCtx.contextBlocks.join('\n\n')}`
          : parsed.systemInstruction;

      const runWithModel = (modelName: string) => {
        const thinkingConfig = buildThinkingConfig(modelName);
        return withTimeout(
          ai.models.generateContent({
            model: modelName,
            contents: parsed.contents,
            config: {
              systemInstruction: finalSystemInstruction,
              ...(thinkingConfig ? { thinkingConfig } : {}),
              ...(parsed.includeTools
                ? { tools: [{ functionDeclarations: ASSISTANT_FUNCTION_DECLARATIONS }] }
                : {}),
            },
          }),
          6000
        );
      };

      let response = null;
      let lastError: unknown;

      for (const modelName of getOrderedHealthyModels()) {
        try {
          response = await runWithModel(modelName);
          modelCooldownUntil.delete(modelName);
          break;
        } catch (err: unknown) {
          lastError = err;
          const status = getErrorStatus(err);
          if (status === 403) {
            throw err;
          }
          markModelOverloaded(modelName, status);
        }
      }

      if (!response) {
        throw lastError ?? new Error('No Gemini model succeeded.');
      }

      const firstCall = response.functionCalls?.[0];
      if (firstCall && firstCall.name) {
        const mappedAction = mapFunctionCallToAction(
          firstCall.name,
          (firstCall.args ?? {}) as Record<string, unknown>,
          parsed.safeContacts,
          parsed.language
        );
        if (mappedAction) {
          const textReply = (response.text ?? '').trim() || mappedAction.reply;
          res.json({
            reply: textReply,
            action: mappedAction.action,
            sources: resolvedCtx.sources.length > 0 ? resolvedCtx.sources : undefined,
            activeSite: resolvedCtx.activeSite,
            sitePage: resolvedCtx.sitePage,
            siteActionLog: resolvedCtx.siteActionLog,
            openBrowser: Boolean(resolvedCtx.openBrowser),
          });
          return;
        }
      }

      const reply = (response.text ?? '').trim();
      if (!reply) {
        res.status(502).json({ error: 'Gemini returned an empty response. Please try again.' });
        return;
      }

      res.json({
        reply,
        sources: resolvedCtx.sources.length > 0 ? resolvedCtx.sources : undefined,
        activeSite: resolvedCtx.activeSite,
        sitePage: resolvedCtx.sitePage,
        siteActionLog: resolvedCtx.siteActionLog,
        openBrowser: Boolean(resolvedCtx.openBrowser),
      });
    } catch (error) {
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/tts', async (req: Request, res: Response) => {
    const ai = getTtsGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key is not configured for text-to-speech.' });
      return;
    }

    const body = req.body as { text?: unknown; language?: unknown };
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    const trimmedText = text.slice(0, 1800);

    try {
      const response = await withTimeout(
        withRetry(() =>
          ai.models.generateContent({
            model: 'gemini-3.8-flash-lite-tts',
            contents: [
              {
                role: 'user',
                parts: [{ text: trimmedText }],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: 'Kore' },
                },
              },
            },
          })
        ),
        12000
      );

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!base64Audio) {
        res.status(502).json({ error: 'No audio data returned by speech synthesis.' });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
      });
    } catch (error) {
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/transcribe', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key is not configured for audio transcription.' });
      return;
    }

    const body = req.body as {
      audioBase64?: unknown;
      mimeType?: unknown;
      language?: unknown;
    };

    const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim() : 'audio/webm';
    const language = typeof body.language === 'string' ? body.language : 'en-US';

    if (!audioBase64) {
      res.status(400).json({ error: 'Audio payload is required.' });
      return;
    }

    const languageName =
      language === 'gu-IN' ? 'Gujarati' : language === 'hi-IN' ? 'Hindi' : 'English';

    const transcribePayload = {
      parts: [
        {
          inlineData: {
            mimeType,
            data: audioBase64,
          },
        },
        {
          text: `Transcribe the spoken audio accurately in ${languageName} (supporting Gujarati, Hindi, and English). Return only the spoken words without commentary.`,
        },
      ],
    };

    try {
      let response = null;
      let lastError: unknown;
      for (const model of ['gemini-3.5-transcribe', 'gemini-3.5-flash-lite'] as const) {
        try {
          response = await withTimeout(
            ai.models.generateContent({ model, contents: transcribePayload }),
            10000
          );
          break;
        } catch (err) {
          lastError = err;
        }
      }

      if (!response) {
        throw lastError ?? new Error('Audio transcription failed.');
      }

      const transcript = (response.text ?? '').trim();
      res.json({ transcript });
    } catch (error) {
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: {
          server: httpServer,
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders(res, filePath) {
          if (
            filePath.endsWith('index.html') ||
            filePath.endsWith('sw.js') ||
            filePath.endsWith('manifest.webmanifest')
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    app.all('/api/*', (_req: Request, res: Response) => {
      res.status(404).json({ error: 'API endpoint not found.' });
    });
    app.get('*', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Global Express error handler so malformed payloads or unexpected exceptions never crash the server
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled Express error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Temporary server error. Please try again.' });
    }
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`MR SOLANKI AI server listening on http://0.0.0.0:${PORT}`);
  });
}

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason);
});

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
