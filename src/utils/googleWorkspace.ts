export interface GmailMessageSummary {
  id: string;
  threadId?: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
  url: string;
}

export interface DriveFileSummary {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  sizeBytes?: number;
  webViewLink: string;
}

export interface CalendarEventSummary {
  id: string;
  summary: string;
  startText: string;
  location?: string;
  organizer?: string;
  htmlLink: string;
}

export interface WorkspaceSnapshot {
  emails?: GmailMessageSummary[];
  driveFiles?: DriveFileSummary[];
  calendarEvents?: CalendarEventSummary[];
}

export class WorkspaceApiAuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = 'WorkspaceApiAuthError';
    this.status = status;
  }
}

export function parseGmailHeader(
  headers: Array<{ name?: string; value?: string }> | undefined,
  headerName: string
): string {
  if (!Array.isArray(headers)) return '';
  const target = headerName.trim().toLowerCase();
  const match = headers.find((h) => h.name?.trim().toLowerCase() === target);
  return match?.value?.trim() ?? '';
}

export function escapeDriveQuery(raw: string): string {
  return raw.replace(/\\/g, '\\\\').replace(/'/g, "\\'").trim().slice(0, 120);
}

export function formatDriveFileSize(sizeBytes?: number): string {
  if (typeof sizeBytes !== 'number' || !Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return '';
  }
  if (sizeBytes < 1024) return `${sizeBytes} B`;
  if (sizeBytes < 1024 * 1024) return `${(sizeBytes / 1024).toFixed(1)} KB`;
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatCalendarEventTime(start?: {
  dateTime?: string;
  date?: string;
}): string {
  if (!start) return '';
  if (start.date && !start.dateTime) {
    return `${start.date} (All day)`;
  }
  if (!start.dateTime) return '';
  const d = new Date(start.dateTime);
  if (Number.isNaN(d.getTime())) return start.dateTime;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function shouldFetchWorkspaceContext(message: string): {
  gmail: boolean;
  drive: boolean;
  calendar: boolean;
} {
  const lower = message.trim();
  const gmail =
    /(?:gmail|email|e-mail|inbox|mail\s*(?:check|read|dikha|vancho|summary|list|dekho|batao)?|latest\s*mail|unread|ઈમેલ|જીમેલ|મેલ|ईमेल|जीमेल|मेल)/i.test(
      lower
    );
  const drive =
    /(?:google\s*drive|my\s*drive|drive\s*(?:file|folder|doc|sheet|pdf|check|list|search|dikha|batao)|cloud\s*storage|ડ્રાઈવ|ड्राइव)/i.test(
      lower
    );
  const calendar =
    /(?:google\s*calendar|calendar|meeting|schedule|appointment|event|today['’]?s?\s*(?:plan|meeting|event)|aaj\s*(?:ni|na|nu|ka)?\s*(?:meeting|schedule|event)|કેલેન્ડર|મીટિંગ|कैलेंडर|मीटिंग)/i.test(
      lower
    );
  return { gmail, drive, calendar };
}

export function buildWorkspaceAiContext(snapshot: WorkspaceSnapshot): string {
  const sections: string[] = [];

  if (snapshot.emails && snapshot.emails.length > 0) {
    const lines = snapshot.emails.slice(0, 12).map((mail, idx) => {
      return `${idx + 1}. From: ${mail.from || 'Unknown'} | Date: ${mail.date || '-'} | Subject: ${mail.subject || '(No subject)'}\n   Snippet: ${mail.snippet || ''}`;
    });
    sections.push(`GMAIL (Recent messages):\n${lines.join('\n')}`);
  } else if (snapshot.emails) {
    sections.push('GMAIL: No matching messages found in inbox.');
  }

  if (snapshot.driveFiles && snapshot.driveFiles.length > 0) {
    const lines = snapshot.driveFiles.slice(0, 15).map((file, idx) => {
      const mod = file.modifiedTime ? file.modifiedTime.slice(0, 10) : '-';
      return `${idx + 1}. ${file.name} (${file.mimeType.split('.').pop() || file.mimeType}, updated ${mod})`;
    });
    sections.push(`GOOGLE DRIVE (Recent files):\n${lines.join('\n')}`);
  } else if (snapshot.driveFiles) {
    sections.push('GOOGLE DRIVE: No matching files found.');
  }

  if (snapshot.calendarEvents && snapshot.calendarEvents.length > 0) {
    const lines = snapshot.calendarEvents.slice(0, 12).map((ev, idx) => {
      const loc = ev.location ? ` | Location: ${ev.location}` : '';
      return `${idx + 1}. ${ev.startText} — ${ev.summary}${loc}`;
    });
    sections.push(`GOOGLE CALENDAR (Upcoming events):\n${lines.join('\n')}`);
  } else if (snapshot.calendarEvents) {
    sections.push('GOOGLE CALENDAR: No upcoming events found.');
  }

  return sections.join('\n\n').slice(0, 12000);
}

async function fetchGoogleWorkspaceJson<T>(
  url: string,
  accessToken: string
): Promise<T> {
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (res.status === 401) {
    throw new WorkspaceApiAuthError(
      'Your Google Workspace session expired. Please reconnect your Google account.',
      401
    );
  }
  if (res.status === 403) {
    throw new WorkspaceApiAuthError(
      'Permission denied for this Google Workspace service. Tap "Sign in with Google" to grant access.',
      403
    );
  }
  if (!res.ok) {
    let msg = `Google API error (${res.status})`;
    try {
      const body = (await res.json()) as { error?: { message?: string } };
      if (body.error?.message) msg = body.error.message;
    } catch {
      // Keep generic message
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export async function listGmailMessages(
  accessToken: string,
  query = '',
  maxResults = 12
): Promise<GmailMessageSummary[]> {
  const params = new URLSearchParams({
    maxResults: String(Math.min(25, Math.max(1, maxResults))),
  });
  if (query.trim()) {
    params.set('q', query.trim().slice(0, 200));
  }
  const listData = await fetchGoogleWorkspaceJson<{
    messages?: Array<{ id: string; threadId?: string }>;
  }>(`https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`, accessToken);

  const refs = listData.messages ?? [];
  if (refs.length === 0) return [];

  const details = await Promise.all(
    refs.slice(0, 12).map(async (ref): Promise<GmailMessageSummary | null> => {
      try {
        const msg = await fetchGoogleWorkspaceJson<{
          id: string;
          threadId?: string;
          snippet?: string;
          payload?: { headers?: Array<{ name?: string; value?: string }> };
        }>(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(ref.id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
          accessToken
        );
        return {
          id: msg.id,
          threadId: msg.threadId,
          subject: parseGmailHeader(msg.payload?.headers, 'Subject') || '(No subject)',
          from: parseGmailHeader(msg.payload?.headers, 'From') || 'Unknown sender',
          date: parseGmailHeader(msg.payload?.headers, 'Date'),
          snippet: msg.snippet ?? '',
          url: `https://mail.google.com/mail/u/0/#all/${encodeURIComponent(msg.id)}`,
        };
      } catch {
        return null;
      }
    })
  );

  return details.filter((item): item is GmailMessageSummary => item !== null);
}

export async function listDriveFiles(
  accessToken: string,
  query = '',
  pageSize = 20
): Promise<DriveFileSummary[]> {
  const parts = ['trashed = false'];
  const escaped = escapeDriveQuery(query);
  if (escaped) {
    parts.push(`name contains '${escaped}'`);
  }
  const params = new URLSearchParams({
    q: parts.join(' and '),
    orderBy: 'modifiedTime desc',
    pageSize: String(Math.min(40, Math.max(1, pageSize))),
    fields: 'files(id,name,mimeType,modifiedTime,size,webViewLink)',
  });
  const data = await fetchGoogleWorkspaceJson<{
    files?: Array<{
      id: string;
      name: string;
      mimeType: string;
      modifiedTime?: string;
      size?: string;
      webViewLink?: string;
    }>;
  }>(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, accessToken);

  return (data.files ?? []).map((f) => ({
    id: f.id,
    name: f.name,
    mimeType: f.mimeType,
    modifiedTime: f.modifiedTime,
    sizeBytes: f.size ? Number(f.size) : undefined,
    webViewLink:
      f.webViewLink || `https://drive.google.com/file/d/${encodeURIComponent(f.id)}/view`,
  }));
}

export async function listCalendarEvents(
  accessToken: string,
  maxResults = 15
): Promise<CalendarEventSummary[]> {
  const params = new URLSearchParams({
    timeMin: new Date().toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: String(Math.min(30, Math.max(1, maxResults))),
  });
  const data = await fetchGoogleWorkspaceJson<{
    items?: Array<{
      id: string;
      summary?: string;
      location?: string;
      htmlLink?: string;
      organizer?: { displayName?: string; email?: string };
      start?: { dateTime?: string; date?: string };
    }>;
  }>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    accessToken
  );

  return (data.items ?? []).map((ev) => ({
    id: ev.id,
    summary: ev.summary?.trim() || '(No title)',
    startText: formatCalendarEventTime(ev.start),
    location: ev.location,
    organizer: ev.organizer?.displayName || ev.organizer?.email,
    htmlLink: ev.htmlLink || 'https://calendar.google.com',
  }));
}
