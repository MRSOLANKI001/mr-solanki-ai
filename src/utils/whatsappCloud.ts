import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { formatWhatsAppDigits } from './assistantActions.ts';

export type WhatsAppJobStatus = 'queued' | 'sending' | 'sent' | 'failed' | 'cancelled';

export interface WhatsAppAutoJob {
  id: string;
  clientId?: string;
  recipientName: string;
  to: string; // E.164 digits without '+'
  message: string;
  templateName?: string;
  templateLang?: string;
  scheduledFor: number;
  createdAt: number;
  status: WhatsAppJobStatus;
  attempts: number;
  lastError?: string;
  sentAt?: number;
  providerMessageId?: string;
}

export interface WhatsAppCloudConfig {
  configured: boolean;
  accessToken: string;
  phoneNumberId: string;
  graphVersion: string;
  cronSecret: string;
  missingVars: string[];
}

export interface WhatsAppStatusSummary {
  configured: boolean;
  cronConfigured: boolean;
  graphVersion: string;
  missingVars: string[];
  queuedCount: number;
  sendingCount: number;
  sentCount: number;
  failedCount: number;
}

export interface CreateWhatsAppJobInput {
  clientId?: unknown;
  recipientName?: unknown;
  to?: unknown;
  message?: unknown;
  templateName?: unknown;
  templateLang?: unknown;
  scheduledFor?: unknown;
}

const TEMPLATE_NAME_RE = /^[a-z0-9_]{1,512}$/;
const TEMPLATE_LANG_RE = /^[a-z]{2}(?:_[A-Z]{2})?$/;
const PHONE_NUMBER_ID_RE = /^\d{5,25}$/;
const GRAPH_VERSION_RE = /^v\d{2}\.\d$/;
const MAX_MESSAGE_LENGTH = 1500;
const MAX_FUTURE_MS = 366 * 86_400_000;
const MAX_PAST_GRACE_MS = 5 * 60_000;
const MAX_ATTEMPTS = 2;

export function getWhatsAppCloudConfig(
  env: NodeJS.ProcessEnv = process.env
): WhatsAppCloudConfig {
  const accessToken = (env.WHATSAPP_ACCESS_TOKEN ?? '').trim();
  const phoneNumberId = (env.WHATSAPP_PHONE_NUMBER_ID ?? '').trim();
  const rawVersion = (env.WHATSAPP_GRAPH_VERSION ?? 'v21.0').trim();
  const graphVersion = GRAPH_VERSION_RE.test(rawVersion) ? rawVersion : 'v21.0';
  const cronSecret = (env.SCHEDULER_CRON_SECRET ?? '').trim();

  const missingVars: string[] = [];
  if (!accessToken) missingVars.push('WHATSAPP_ACCESS_TOKEN');
  if (!phoneNumberId || !PHONE_NUMBER_ID_RE.test(phoneNumberId)) {
    missingVars.push('WHATSAPP_PHONE_NUMBER_ID');
  }

  return {
    configured: missingVars.length === 0,
    accessToken,
    phoneNumberId,
    graphVersion,
    cronSecret,
    missingVars,
  };
}

export function verifyCronBearerToken(
  authHeader: string | undefined,
  expectedSecret: string
): boolean {
  if (!expectedSecret || !authHeader) return false;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return false;
  const provided = match[1].trim();
  if (!provided) return false;

  // Hash both values to fixed-length digests before constant-time comparison
  const providedDigest = crypto.createHash('sha256').update(provided).digest();
  const expectedDigest = crypto.createHash('sha256').update(expectedSecret).digest();
  return crypto.timingSafeEqual(providedDigest, expectedDigest);
}

export function validateCreateWhatsAppJobInput(
  input: CreateWhatsAppJobInput,
  now: number = Date.now()
): { ok: true; value: Omit<WhatsAppAutoJob, 'id' | 'createdAt' | 'status' | 'attempts'> } | { ok: false; error: string } {
  const rawTo = typeof input.to === 'string' ? input.to.trim() : '';
  const digits = formatWhatsAppDigits(rawTo);
  if (digits.length < 8 || digits.length > 15) {
    return { ok: false, error: 'Please provide a valid WhatsApp phone number with country code (e.g. 9876543210).' };
  }

  const rawTemplateName =
    typeof input.templateName === 'string' ? input.templateName.trim().toLowerCase() : '';
  if (rawTemplateName && !TEMPLATE_NAME_RE.test(rawTemplateName)) {
    return {
      ok: false,
      error: 'Template name can only contain lowercase letters, numbers, and underscores.',
    };
  }

  const rawTemplateLang =
    typeof input.templateLang === 'string' && input.templateLang.trim()
      ? input.templateLang.trim()
      : 'en_US';
  if (rawTemplateName && !TEMPLATE_LANG_RE.test(rawTemplateLang)) {
    return {
      ok: false,
      error: 'Template language must be a valid code like en_US, gu, or hi.',
    };
  }

  const message = typeof input.message === 'string' ? input.message.trim().slice(0, MAX_MESSAGE_LENGTH) : '';
  if (!message && !rawTemplateName) {
    return { ok: false, error: 'Please write a message text or specify an approved Meta template name.' };
  }

  const scheduledFor = typeof input.scheduledFor === 'number' ? input.scheduledFor : Number.NaN;
  if (!Number.isFinite(scheduledFor)) {
    return { ok: false, error: 'Please select a valid date and time.' };
  }
  if (scheduledFor < now - MAX_PAST_GRACE_MS) {
    return { ok: false, error: 'Scheduled time must be in the future (or within the last few minutes).' };
  }
  if (scheduledFor > now + MAX_FUTURE_MS) {
    return { ok: false, error: 'Scheduled time cannot be more than 1 year ahead.' };
  }

  const recipientName =
    typeof input.recipientName === 'string' && input.recipientName.trim()
      ? input.recipientName.trim().slice(0, 80)
      : digits;

  const clientId =
    typeof input.clientId === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(input.clientId.trim())
      ? input.clientId.trim()
      : undefined;

  return {
    ok: true,
    value: {
      clientId,
      recipientName,
      to: digits,
      message,
      templateName: rawTemplateName || undefined,
      templateLang: rawTemplateName ? rawTemplateLang : undefined,
      scheduledFor,
    },
  };
}

export function buildMetaWhatsAppPayload(job: Pick<WhatsAppAutoJob, 'to' | 'message' | 'templateName' | 'templateLang'>): Record<string, unknown> {
  if (job.templateName) {
    const template: Record<string, unknown> = {
      name: job.templateName,
      language: { code: job.templateLang || 'en_US' },
    };
    if (job.message.trim()) {
      template.components = [
        {
          type: 'body',
          parameters: [{ type: 'text', text: job.message.trim().slice(0, 1024) }],
        },
      ];
    }
    return {
      messaging_product: 'whatsapp',
      to: job.to,
      type: 'template',
      template,
    };
  }

  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: job.to,
    type: 'text',
    text: {
      preview_url: false,
      body: job.message.trim().slice(0, MAX_MESSAGE_LENGTH),
    },
  };
}

export function sanitizeMetaErrorMessage(status: number, body: unknown): string {
  const obj = body && typeof body === 'object' ? (body as { error?: { message?: unknown; code?: unknown } }) : null;
  const code = typeof obj?.error?.code === 'number' ? obj.error.code : undefined;
  const rawMessage = typeof obj?.error?.message === 'string' ? obj.error.message.trim() : '';

  if (status === 401 || code === 190) {
    return 'WhatsApp access token is invalid or expired. Update WHATSAPP_ACCESS_TOKEN in Secrets.';
  }
  if (code === 131047 || /24 hours|re-engagement/i.test(rawMessage)) {
    return '24-hour customer reply window closed. Use an approved Meta Template Name for background sends.';
  }
  if (code === 132001 || /template name does not exist/i.test(rawMessage)) {
    return 'Meta template name or language was not found in your WhatsApp Business account.';
  }
  if (rawMessage) {
    return rawMessage.slice(0, 180);
  }
  return `Meta WhatsApp API returned status ${status}.`;
}

export async function sendMetaWhatsAppMessage(
  job: Pick<WhatsAppAutoJob, 'to' | 'message' | 'templateName' | 'templateLang'>,
  config: WhatsAppCloudConfig,
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: true; messageId?: string } | { ok: false; error: string }> {
  if (!config.configured) {
    return {
      ok: false,
      error: 'WhatsApp Cloud API is not configured. Set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in Secrets.',
    };
  }

  const url = `https://graph.facebook.com/${config.graphVersion}/${config.phoneNumberId}/messages`;
  const payload = buildMetaWhatsAppPayload(job);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const json = (await response.json().catch(() => null)) as
      | { messages?: Array<{ id?: unknown }>; error?: { message?: unknown; code?: unknown } }
      | null;

    if (!response.ok) {
      return { ok: false, error: sanitizeMetaErrorMessage(response.status, json) };
    }

    const messageId =
      Array.isArray(json?.messages) && typeof json.messages[0]?.id === 'string'
        ? json.messages[0].id
        : undefined;
    return { ok: true, messageId };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, error: 'Meta WhatsApp API request timed out.' };
    }
    return { ok: false, error: 'Could not reach Meta WhatsApp API right now.' };
  } finally {
    clearTimeout(timeout);
  }
}

export function selectDueJobs(jobs: readonly WhatsAppAutoJob[], now: number): WhatsAppAutoJob[] {
  return jobs
    .filter((job) => job.status === 'queued' && job.scheduledFor <= now && job.attempts < MAX_ATTEMPTS)
    .sort((a, b) => a.scheduledFor - b.scheduledFor);
}

export function summarizeWhatsAppQueue(
  jobs: readonly WhatsAppAutoJob[],
  config: WhatsAppCloudConfig
): WhatsAppStatusSummary {
  let queuedCount = 0;
  let sendingCount = 0;
  let sentCount = 0;
  let failedCount = 0;
  for (const job of jobs) {
    if (job.status === 'queued') queuedCount += 1;
    else if (job.status === 'sending') sendingCount += 1;
    else if (job.status === 'sent') sentCount += 1;
    else if (job.status === 'failed') failedCount += 1;
  }

  return {
    configured: config.configured,
    cronConfigured: Boolean(config.cronSecret),
    graphVersion: config.graphVersion,
    missingVars: config.missingVars,
    queuedCount,
    sendingCount,
    sentCount,
    failedCount,
  };
}

function createJobId(): string {
  return `waj_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
}

export class WhatsAppJobStore {
  private readonly filePath: string;
  private readonly dataDir: string;
  private jobs: WhatsAppAutoJob[] = [];
  private isProcessing = false;

  constructor(baseDir: string = process.cwd()) {
    this.dataDir = path.resolve(baseDir, '.data');
    this.filePath = path.resolve(this.dataDir, 'whatsapp-jobs.json');
    if (!this.filePath.startsWith(this.dataDir + path.sep)) {
      throw new Error('Invalid queue storage path.');
    }
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    try {
      if (!fs.existsSync(this.filePath)) return;
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as unknown;
      if (!Array.isArray(raw)) return;
      const loaded: WhatsAppAutoJob[] = [];
      for (const entry of raw) {
        if (!entry || typeof entry !== 'object') continue;
        const e = entry as Record<string, unknown>;
        if (
          typeof e.id !== 'string' ||
          typeof e.to !== 'string' ||
          typeof e.scheduledFor !== 'number' ||
          !Number.isFinite(e.scheduledFor)
        ) {
          continue;
        }
        const status: WhatsAppJobStatus =
          e.status === 'queued' ||
          e.status === 'sending' ||
          e.status === 'sent' ||
          e.status === 'failed' ||
          e.status === 'cancelled'
            ? e.status === 'sending'
              ? 'queued'
              : e.status
            : 'queued';
        loaded.push({
          id: e.id,
          clientId: typeof e.clientId === 'string' ? e.clientId : undefined,
          recipientName: typeof e.recipientName === 'string' ? e.recipientName : e.to,
          to: e.to,
          message: typeof e.message === 'string' ? e.message : '',
          templateName: typeof e.templateName === 'string' ? e.templateName : undefined,
          templateLang: typeof e.templateLang === 'string' ? e.templateLang : undefined,
          scheduledFor: e.scheduledFor,
          createdAt: typeof e.createdAt === 'number' ? e.createdAt : Date.now(),
          status,
          attempts: typeof e.attempts === 'number' ? e.attempts : 0,
          lastError: typeof e.lastError === 'string' ? e.lastError : undefined,
          sentAt: typeof e.sentAt === 'number' ? e.sentAt : undefined,
          providerMessageId: typeof e.providerMessageId === 'string' ? e.providerMessageId : undefined,
        });
      }
      this.jobs = loaded.slice(-200);
    } catch {
      this.jobs = [];
    }
  }

  private persistToDisk(): void {
    try {
      if (!fs.existsSync(this.dataDir)) {
        fs.mkdirSync(this.dataDir, { recursive: true });
      }
      const tmpPath = `${this.filePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.jobs.slice(-200), null, 2), 'utf8');
      fs.renameSync(tmpPath, this.filePath);
    } catch {
      // Ignore read-only filesystem errors in constrained hosts; in-memory queue stays active
    }
  }

  listJobs(): WhatsAppAutoJob[] {
    return [...this.jobs]
      .filter((j) => j.status !== 'cancelled')
      .sort((a, b) => a.scheduledFor - b.scheduledFor);
  }

  getJob(id: string): WhatsAppAutoJob | undefined {
    return this.jobs.find((j) => j.id === id);
  }

  upsertJob(value: Omit<WhatsAppAutoJob, 'id' | 'createdAt' | 'status' | 'attempts'>): WhatsAppAutoJob {
    const existingIndex = value.clientId
      ? this.jobs.findIndex((j) => j.clientId === value.clientId && j.status !== 'sent')
      : -1;

    if (existingIndex >= 0) {
      const updated: WhatsAppAutoJob = {
        ...this.jobs[existingIndex],
        ...value,
        status: 'queued',
        attempts: 0,
        lastError: undefined,
      };
      this.jobs[existingIndex] = updated;
      this.persistToDisk();
      return updated;
    }

    const created: WhatsAppAutoJob = {
      id: createJobId(),
      ...value,
      createdAt: Date.now(),
      status: 'queued',
      attempts: 0,
    };
    this.jobs.push(created);
    if (this.jobs.length > 200) {
      this.jobs = this.jobs.slice(-200);
    }
    this.persistToDisk();
    return created;
  }

  cancelJob(id: string): boolean {
    const job = this.jobs.find((j) => j.id === id);
    if (!job || job.status === 'sent') return false;
    job.status = 'cancelled';
    this.persistToDisk();
    return true;
  }

  retryJob(id: string): WhatsAppAutoJob | null {
    const job = this.jobs.find((j) => j.id === id);
    if (!job || job.status === 'sent') return null;
    job.status = 'queued';
    job.attempts = 0;
    job.lastError = undefined;
    job.scheduledFor = Math.min(job.scheduledFor, Date.now());
    this.persistToDisk();
    return job;
  }

  async processDueJobs(
    config: WhatsAppCloudConfig = getWhatsAppCloudConfig(),
    now: number = Date.now(),
    fetchImpl: typeof fetch = fetch
  ): Promise<{ processed: number; sent: number; failed: number; skippedReason?: string }> {
    if (this.isProcessing) {
      return { processed: 0, sent: 0, failed: 0, skippedReason: 'already_running' };
    }
    if (!config.configured) {
      return { processed: 0, sent: 0, failed: 0, skippedReason: 'not_configured' };
    }

    const due = selectDueJobs(this.jobs, now);
    if (due.length === 0) {
      return { processed: 0, sent: 0, failed: 0 };
    }

    this.isProcessing = true;
    let sent = 0;
    let failed = 0;
    try {
      for (const job of due) {
        job.status = 'sending';
        job.attempts += 1;
        this.persistToDisk();

        const result = await sendMetaWhatsAppMessage(job, config, fetchImpl);
        if (result.ok) {
          job.status = 'sent';
          job.sentAt = Date.now();
          job.providerMessageId = result.messageId;
          job.lastError = undefined;
          sent += 1;
        } else {
          job.lastError = result.error;
          job.status = job.attempts >= MAX_ATTEMPTS ? 'failed' : 'queued';
          if (job.status === 'failed') failed += 1;
        }
        this.persistToDisk();
      }
      return { processed: due.length, sent, failed };
    } finally {
      this.isProcessing = false;
    }
  }
}
