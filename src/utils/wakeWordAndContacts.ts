import type { SavedContact } from '../types/chat';
import { normalizePhoneNumber } from './assistantActions';

export interface WakeWordMatch {
  triggered: boolean;
  commandAfterWake: string;
}

const BASE_WAKE_PHRASES = [
  'hey mr solanki ai',
  'ok mr solanki ai',
  'hello mr solanki ai',
  'hey mister solanki ai',
  'hey mr solanki',
  'ok mr solanki',
  'hello mr solanki',
  'hey mister solanki',
  'ok mister solanki',
  'mr solanki ai',
  'mister solanki ai',
  'mr. solanki',
  'mr solanki',
  'mister solanki',
  'hey solanki',
  'ok solanki',
  'solanki ai',
  'મિસ્ટર સોલંકી એઆઈ',
  'મિસ્ટર સોલંકી',
  'હે મિસ્ટર સોલંકી',
  'હે સોલંકી',
  'સોલંકી એઆઈ',
  'मिस्टर सोलंकी एआई',
  'मिस्टर सोलंकी',
  'हे मिस्टर सोलंकी',
  'हे सोलंकी',
  'सोलंकी एआई',
  'hello',
  'helo',
  'hallo',
  'હેલો',
  'હેલ્લો',
  'हेलो',
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Checks whether a spoken transcript contains the "Mr Solanki" (or custom app name) wake word,
 * and extracts any trailing command spoken in the same breath.
 */
export function parseWakeWordPhrase(
  transcript: string,
  customAppName?: string
): WakeWordMatch {
  const cleaned = transcript.trim();
  if (!cleaned) {
    return { triggered: false, commandAfterWake: '' };
  }

  const phrases = [...BASE_WAKE_PHRASES];
  if (customAppName && customAppName.trim().length >= 3) {
    const customLower = customAppName.trim().toLowerCase();
    if (!phrases.includes(customLower)) {
      phrases.unshift(customLower);
      phrases.unshift(`hey ${customLower}`);
    }
  }

  // Sort longest first so "hey mr solanki ai" matches before "mr solanki"
  phrases.sort((a, b) => b.length - a.length);

  for (const phrase of phrases) {
    const pattern = new RegExp(`(?:^|[\\s,!.?])${escapeRegex(phrase)}(?:[\\s,!.?:;-]+(.*))?$`, 'i');
    const match = cleaned.match(pattern);
    if (match) {
      const remainder = (match[1] ?? '').trim();
      return { triggered: true, commandAfterWake: remainder };
    }
  }

  return { triggered: false, commandAfterWake: '' };
}

/**
 * Parses a standard .vcf (vCard 2.1/3.0/4.0) file exported from Android, iPhone,
 * or Google Contacts into name + phone entries.
 */
export function parseVCardContacts(vcfContent: string): Array<{ name: string; phone: string }> {
  const results: Array<{ name: string; phone: string }> = [];
  if (!vcfContent.trim()) return results;

  // Unfold RFC 6350 folded lines (CRLF + single space/tab)
  const unfolded = vcfContent.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const cards = unfolded.split(/BEGIN:VCARD/i).slice(1);

  for (const card of cards) {
    const lines = card.split(/\r?\n/);
    let fullName = '';
    let structuredName = '';
    let phone = '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || /^END:VCARD$/i.test(line)) continue;

      const colonIndex = line.indexOf(':');
      if (colonIndex === -1) continue;

      const keyPart = line.slice(0, colonIndex).toUpperCase();
      const valuePart = line.slice(colonIndex + 1).trim();
      if (!valuePart) continue;

      if (keyPart === 'FN' || keyPart.startsWith('FN;')) {
        fullName = valuePart;
      } else if ((keyPart === 'N' || keyPart.startsWith('N;')) && !structuredName) {
        const parts = valuePart
          .split(';')
          .map((p) => p.trim())
          .filter(Boolean);
        // vCard N format: Family;Given;Additional;Prefix;Suffix
        if (parts.length >= 2) {
          structuredName = `${parts[1]} ${parts[0]}`.trim();
        } else if (parts.length === 1) {
          structuredName = parts[0];
        }
      } else if ((keyPart === 'TEL' || keyPart.startsWith('TEL;')) && !phone) {
        const normalized = normalizePhoneNumber(valuePart);
        if (normalized.replace(/\D/g, '').length >= 3) {
          phone = normalized;
        }
      }
    }

    const finalName = (fullName || structuredName).trim();
    if (finalName && phone) {
      results.push({ name: finalName, phone });
    }
  }

  return results;
}

/**
 * Merges imported contacts into existing saved contacts without duplicating
 * matching names or phone numbers.
 */
export function mergeContacts(
  existing: readonly SavedContact[],
  incoming: readonly { name: string; phone: string }[],
  idFactory: () => string = () =>
    `contact_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
): { merged: SavedContact[]; addedCount: number } {
  const merged = [...existing];
  let addedCount = 0;

  for (const item of incoming) {
    const cleanName = item.name.trim();
    const cleanPhone = normalizePhoneNumber(item.phone);
    if (!cleanName || cleanPhone.replace(/\D/g, '').length < 3) continue;

    const cleanDigits = cleanPhone.replace(/\D/g, '');
    const matchIndex = merged.findIndex(
      (c) =>
        c.name.trim().toLowerCase() === cleanName.toLowerCase() ||
        c.phone.replace(/\D/g, '') === cleanDigits
    );

    if (matchIndex >= 0) {
      merged[matchIndex] = {
        ...merged[matchIndex],
        name: cleanName,
        phone: cleanPhone,
      };
    } else {
      merged.push({
        id: idFactory(),
        name: cleanName,
        phone: cleanPhone,
      });
      addedCount += 1;
    }
  }

  return { merged, addedCount };
}

interface NavigatorContactsManager {
  select: (
    properties: string[],
    options?: { multiple?: boolean }
  ) => Promise<Array<{ name?: string[]; tel?: string[] }>>;
}

export function isContactPickerSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as unknown as { contacts?: NavigatorContactsManager };
  return Boolean(nav.contacts && typeof nav.contacts.select === 'function');
}

/**
 * Opens the native mobile Contact Picker API (Android Chrome / Edge)
 * so users can select contacts directly from their phone book without manual typing.
 */
export async function pickPhoneContacts(multiple = true): Promise<{
  supported: boolean;
  contacts: Array<{ name: string; phone: string }>;
  cancelled?: boolean;
}> {
  if (!isContactPickerSupported()) {
    return { supported: false, contacts: [] };
  }

  const nav = navigator as unknown as { contacts: NavigatorContactsManager };
  try {
    const picked = await nav.contacts.select(['name', 'tel'], { multiple });
    const mapped: Array<{ name: string; phone: string }> = [];
    for (const entry of picked) {
      const name = entry.name?.[0]?.trim() ?? '';
      const phone = entry.tel?.[0] ? normalizePhoneNumber(entry.tel[0]) : '';
      if (phone.replace(/\D/g, '').length >= 3) {
        mapped.push({ name: name || phone, phone });
      }
    }
    return { supported: true, contacts: mapped };
  } catch (err: unknown) {
    const errName =
      typeof err === 'object' && err !== null && 'name' in err
        ? String((err as { name?: unknown }).name)
        : '';
    if (errName === 'AbortError') {
      return { supported: true, contacts: [], cancelled: true };
    }
    return { supported: true, contacts: [] };
  }
}
