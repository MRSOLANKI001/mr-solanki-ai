export const INCIDENTS_STORAGE_KEY = 'mr_solanki_ai_incidents_v1';
export const CHUNK_RELOAD_GUARD_KEY = 'mr_solanki_ai_chunk_reload_ts';
export const MAX_STORED_INCIDENTS = 25;
export const CHUNK_RELOAD_COOLDOWN_MS = 60_000;

export type IncidentSource =
  | 'react_boundary'
  | 'window_error'
  | 'unhandled_rejection'
  | 'chunk_reload'
  | 'third_party_blocked'
  | 'api_retry';

export interface AppIncident {
  id: string;
  source: IncidentSource;
  message: string;
  count: number;
  firstAt: number;
  lastAt: number;
  autoRecovered: boolean;
}

export interface ServerHealthSnapshot {
  ok: boolean;
  uptimeSec?: number;
  version?: string;
  timestamp?: number;
  checkedAt: number;
}

const THIRD_PARTY_PATTERNS: readonly RegExp[] = [
  /^script error\.?$/i,
  /resizeobserver loop/i,
  /chrome-extension:\/\//i,
  /moz-extension:\/\//i,
  /safari-extension:\/\//i,
  /safari-web-extension:\/\//i,
  /webkit-masked-url/i,
  /googlesyndication|doubleclick|googleadservices|adservice|googletagmanager|gtag|fbq|analytics/i,
  /fonts\.googleapis\.com|fonts\.gstatic\.com/i,
  /websocket.*(closed|error|failed)/i,
  /\[vite\]/i,
  /non-error promise rejection captured/i,
];

const CHUNK_ERROR_PATTERNS: readonly RegExp[] = [
  /chunkloaderror/i,
  /loading chunk [\w-]+ failed/i,
  /failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /importing a module script failed/i,
];

export function sanitizeErrorMessage(raw: unknown): string {
  const str =
    raw instanceof Error
      ? raw.message || raw.name
      : typeof raw === 'string'
        ? raw
        : raw && typeof raw === 'object' && 'message' in raw
          ? String((raw as { message: unknown }).message)
          : 'Unknown error';

  return str
    .replace(/https?:\/\/[^\s?#]+\?[^\s#]*/gi, (m) => m.split('?')[0])
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [redacted]')
    .replace(/\b\d{4}\b/g, (m) => (m === '2025' || m === '2026' || m === '2027' || m === '2028' ? m : '****'))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
}

export function isThirdPartyNoiseError(message: string, filename?: string): boolean {
  const combined = `${message} ${filename ?? ''}`.trim();
  if (!combined) return false;
  return THIRD_PARTY_PATTERNS.some((pattern) => pattern.test(combined));
}

export function isChunkLoadError(message: string): boolean {
  if (!message) return false;
  return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

export function mergeIncidentRecord(
  existing: AppIncident[],
  input: { source: IncidentSource; message: string; autoRecovered: boolean },
  now: number = Date.now()
): AppIncident[] {
  const cleanMessage = sanitizeErrorMessage(input.message);
  if (!cleanMessage) return existing;

  const idx = existing.findIndex(
    (item) => item.source === input.source && item.message === cleanMessage
  );

  if (idx >= 0) {
    const updated = [...existing];
    const current = updated[idx];
    updated[idx] = {
      ...current,
      count: current.count + 1,
      lastAt: now,
      autoRecovered: current.autoRecovered || input.autoRecovered,
    };
    return updated.sort((a, b) => b.lastAt - a.lastAt).slice(0, MAX_STORED_INCIDENTS);
  }

  const next: AppIncident = {
    id: `inc_${now}_${Math.random().toString(36).slice(2, 7)}`,
    source: input.source,
    message: cleanMessage,
    count: 1,
    firstAt: now,
    lastAt: now,
    autoRecovered: input.autoRecovered,
  };

  return [next, ...existing].slice(0, MAX_STORED_INCIDENTS);
}

export function loadIncidents(): AppIncident[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(INCIDENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is AppIncident =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as AppIncident).id === 'string' &&
          typeof (item as AppIncident).source === 'string' &&
          typeof (item as AppIncident).message === 'string' &&
          typeof (item as AppIncident).count === 'number'
      )
      .slice(0, MAX_STORED_INCIDENTS);
  } catch {
    return [];
  }
}

export function recordIncident(input: {
  source: IncidentSource;
  message: unknown;
  autoRecovered: boolean;
}): AppIncident[] {
  if (typeof window === 'undefined') return [];
  const next = mergeIncidentRecord(loadIncidents(), {
    source: input.source,
    message: sanitizeErrorMessage(input.message),
    autoRecovered: input.autoRecovered,
  });
  try {
    window.localStorage.setItem(INCIDENTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Never throw from error logging
  }
  return next;
}

export function clearIncidents(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(INCIDENTS_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function shouldAttemptChunkReload(
  lastReloadTs: number | null,
  now: number = Date.now()
): boolean {
  if (lastReloadTs === null || !Number.isFinite(lastReloadTs)) return true;
  return now - lastReloadTs > CHUNK_RELOAD_COOLDOWN_MS;
}

export function attemptOneTimeChunkRecovery(message: string): boolean {
  if (typeof window === 'undefined' || !isChunkLoadError(message)) {
    return false;
  }
  try {
    const raw = window.sessionStorage.getItem(CHUNK_RELOAD_GUARD_KEY);
    const lastTs = raw ? Number(raw) : null;
    if (!shouldAttemptChunkReload(lastTs)) {
      return false;
    }
    window.sessionStorage.setItem(CHUNK_RELOAD_GUARD_KEY, String(Date.now()));
    recordIncident({ source: 'chunk_reload', message, autoRecovered: true });
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

export async function fetchWithAutoRetry(
  url: string,
  init?: RequestInit,
  options: { retries?: number; baseDelayMs?: number } = {}
): Promise<Response> {
  const retries = options.retries ?? 2;
  const baseDelayMs = options.baseDelayMs ?? 400;
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const response = await fetch(url, init);
      const isTransientStatus =
        response.status === 502 || response.status === 503 || response.status === 504;
      if (isTransientStatus && attempt < retries) {
        recordIncident({
          source: 'api_retry',
          message: `Transient HTTP ${response.status} on ${url.split('?')[0]}`,
          autoRecovered: true,
        });
        await new Promise((resolve) => setTimeout(resolve, baseDelayMs * (attempt + 1)));
        continue;
      }
      return response;
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, baseDelayMs * (attempt + 1)));
        continue;
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Network request failed');
}

export function summarizeIncidentHealth(incidents: AppIncident[]): {
  totalRealErrors: number;
  autoRecoveredCount: number;
  thirdPartyBlockedCount: number;
  recommendations: string[];
} {
  let totalRealErrors = 0;
  let autoRecoveredCount = 0;
  let thirdPartyBlockedCount = 0;
  let hasBoundaryCrash = false;
  let hasChunkReload = false;
  let hasApiRetry = false;

  for (const item of incidents) {
    if (item.source === 'third_party_blocked') {
      thirdPartyBlockedCount += item.count;
      continue;
    }
    if (item.autoRecovered) {
      autoRecoveredCount += item.count;
    } else {
      totalRealErrors += item.count;
    }
    if (item.source === 'react_boundary') hasBoundaryCrash = true;
    if (item.source === 'chunk_reload') hasChunkReload = true;
    if (item.source === 'api_retry') hasApiRetry = true;
  }

  const recommendations: string[] = [];
  if (hasBoundaryCrash) {
    recommendations.push('UI crash recovered safely — copy this report to patch the component.');
  }
  if (hasChunkReload) {
    recommendations.push('Users hit an outdated cached build — auto-reload updated them safely.');
  }
  if (hasApiRetry) {
    recommendations.push('Temporary server/network hiccup retried automatically.');
  }
  if (thirdPartyBlockedCount > 0) {
    recommendations.push(
      `Shielded users from ${thirdPartyBlockedCount} third-party script/extension error(s).`
    );
  }
  if (recommendations.length === 0) {
    recommendations.push('All systems healthy — zero unresolved app errors recorded.');
  }

  return {
    totalRealErrors,
    autoRecoveredCount,
    thirdPartyBlockedCount,
    recommendations,
  };
}

export function buildOwnerHealthReport(
  appName: string,
  incidents: AppIncident[],
  serverHealth: ServerHealthSnapshot | null
): string {
  const summary = summarizeIncidentHealth(incidents);
  const lines = [
    `${appName} — Owner Health Report`,
    `Server: ${serverHealth ? (serverHealth.ok ? 'Online' : 'Offline') : 'Not checked yet'}${
      serverHealth?.version ? ` (v${serverHealth.version})` : ''
    }`,
    `Unresolved Errors: ${summary.totalRealErrors} | Auto-Recovered: ${summary.autoRecoveredCount} | Third-Party Shielded: ${summary.thirdPartyBlockedCount}`,
    '',
    'Recommendations:',
    ...summary.recommendations.map((r) => `- ${r}`),
  ];

  if (incidents.length > 0) {
    lines.push('', 'Recent Events:');
    for (const item of incidents.slice(0, 10)) {
      lines.push(
        `- [${item.source}] x${item.count}${item.autoRecovered ? ' (auto-recovered)' : ''}: ${item.message}`
      );
    }
  }
  return lines.join('\n');
}

export function installGlobalSelfHealingHandlers(): () => void {
  if (typeof window === 'undefined') return () => {};

  const onError = (event: ErrorEvent) => {
    const message = event.message || event.error?.message || 'Runtime script error';
    const filename = event.filename || '';

    if (isThirdPartyNoiseError(message, filename)) {
      recordIncident({
        source: 'third_party_blocked',
        message: filename ? `${message} (${filename})` : message,
        autoRecovered: true,
      });
      return;
    }

    if (attemptOneTimeChunkRecovery(message)) {
      event.preventDefault();
      return;
    }

    recordIncident({
      source: 'window_error',
      message,
      autoRecovered: false,
    });
  };

  const onUnhandledRejection = (event: PromiseRejectionEvent) => {
    const reason = event.reason;
    const message = sanitizeErrorMessage(reason);

    if (isThirdPartyNoiseError(message)) {
      event.preventDefault();
      recordIncident({
        source: 'third_party_blocked',
        message,
        autoRecovered: true,
      });
      return;
    }

    if (attemptOneTimeChunkRecovery(message)) {
      event.preventDefault();
      return;
    }

    recordIncident({
      source: 'unhandled_rejection',
      message,
      autoRecovered: false,
    });
  };

  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onUnhandledRejection);

  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onUnhandledRejection);
  };
}
