import type { AnalyticsProps, UtmParams } from './types.js';

export const REDACTED = '[redacted]';

export const MAX_EVENTS_PER_BATCH = 100;
export const SAFE_ENVELOPE_BYTES = 60000;
export const MAX_QUEUE_SIZE = 200;
export const MAX_PROPS = 20;
export const MAX_PROP_KEY_LENGTH = 64;
export const MAX_PROP_VALUE_LENGTH = 256;
export const MAX_PATH_LENGTH = 512;
export const MAX_SUBJECT_ID_LENGTH = 128;

export const APP_NAME_RE = /^[a-z][a-z0-9-]{1,63}$/;
export const EVENT_NAME_RE = /^([a-z][a-z0-9_]{1,63}|\$exposure)$/;

export const SERVER_ONLY_EVENTS: ReadonlySet<string> = new Set([
  'user_created',
  'signup_completed',
  'first_backtest_submitted',
  'checkout_completed',
]);

export const FORBIDDEN_EXACT_KEYS: ReadonlySet<string> = new Set([
  'email',
  'e_mail',
  'phone',
  'tel',
  'name',
  'first_name',
  'last_name',
  'address',
  'password',
  'passwd',
  'token',
  'secret',
  'ssn',
  'card',
  'credit_card',
  'iban',
  'ip',
  'ua',
  'user_agent',
  'useragent',
  'authorization',
  'cookie',
]);

export const COMPOUND_PII_KEY_RE =
  /(?:^|_)(?:ip|email|e_mail|phone|passw[a-z]*|token|secret)(?:_|$)/i;

const JWT_RE = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g;
const BEARER_RE = /\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// Alphanumeric bounds (like joy-signal's \b) keep `std::collections` and `Foo::bar` non-PII; the Thai phone one keeps UUIDs.
const IPV6_RE =
  /(?<![0-9A-Za-z])(?:(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|(?:[0-9a-fA-F]{1,4}:){1,7}:|(?:[0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|(?:[0-9a-fA-F]{1,4}:){1,5}(?::[0-9a-fA-F]{1,4}){1,2}|(?:[0-9a-fA-F]{1,4}:){1,4}(?::[0-9a-fA-F]{1,4}){1,3}|(?:[0-9a-fA-F]{1,4}:){1,3}(?::[0-9a-fA-F]{1,4}){1,4}|(?:[0-9a-fA-F]{1,4}:){1,2}(?::[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:(?::[0-9a-fA-F]{1,4}){1,6}|:(?::[0-9a-fA-F]{1,4}){1,7})(?![0-9A-Za-z:])/g;
// joy-signal pii.rs also flags 6+ bare hex groups and any `hex::` prefix; runs after the full IPv6 match above.
const IPV6_SERVER_RE =
  /(?<![0-9A-Za-z])(?:(?:[0-9a-fA-F]{1,4}:){5,7}[0-9a-fA-F]{1,4}(?![0-9A-Za-z])|(?:[0-9a-fA-F]{1,4}:){1,6}:)/g;
const IPV4_RE =
  /(?<![0-9A-Za-z])(?:(?:25[0-5]|2[0-4][0-9]|1?[0-9]?[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1?[0-9]?[0-9])(?![0-9A-Za-z])/g;
const INTL_PHONE_RE = /\+[1-9][0-9]{7,14}/g;
const THAI_PHONE_RE = /(?<![0-9A-Za-z])0[689][0-9]?[- ]?[0-9]{3}[- ]?[0-9]{4}(?![0-9A-Za-z])/g;

const PII_VALUE_REGEXES = [
  JWT_RE,
  BEARER_RE,
  EMAIL_RE,
  IPV6_RE,
  IPV6_SERVER_RE,
  IPV4_RE,
  INTL_PHONE_RE,
  THAI_PHONE_RE,
];
// Only these can match between two NULs without a match in the whole stripped text; the email one is too slow to repeat
const BOUNDARY_REGEXES = PII_VALUE_REGEXES.filter((re) => /\\b|\(\?</.test(re.source));

export function stripNullBytes(input: string): string {
  return input.replace(/\0/g, '');
}

/** Caps by Unicode scalar count, so a surrogate pair is never split. */
function truncateScalars(input: string, max: number): string {
  return input.length > max ? [...input].slice(0, max).join('') : input;
}

// shortcut: only the first 16 NUL runs are paired, so 153 views at most; raise it if PII hides behind more
const MAX_NUL_CUTS = 16;

interface PiiView {
  text: string;
  regexes: RegExp[];
  /** Index in the raw input of the char at `i` in `text`. */
  toRaw: (i: number) => number;
}

/**
 * The texts to scan for PII. A NUL can bound a match or split one, so besides the raw text
 * this has the NUL-stripped text between every two cuts (start, NULs, end).
 */
function piiViews(input: string): PiiView[] {
  const views: PiiView[] = [{ text: input, regexes: PII_VALUE_REGEXES, toRaw: (i) => i }];
  if (!input.includes('\0')) return views;

  // Raw index of each char of the stripped text
  const kept: number[] = [];
  // Offsets in the stripped text, so a run of NULs is one cut
  const cuts = [0];
  for (let i = 0; i < input.length; i++) {
    if (input[i] !== '\0') kept.push(i);
    else if (cuts.length <= MAX_NUL_CUTS && cuts[cuts.length - 1] !== kept.length) cuts.push(kept.length);
  }
  if (cuts[cuts.length - 1] !== kept.length) cuts.push(kept.length);

  const clean = stripNullBytes(input);
  for (const [n, start] of cuts.entries()) {
    for (const end of cuts.slice(n + 1)) {
      const text = clean.slice(start, end);
      const regexes = text === clean ? PII_VALUE_REGEXES : BOUNDARY_REGEXES;
      views.push({ text, regexes, toRaw: (i) => kept[start + i] });
    }
  }
  return views;
}

export function containsPiiValue(input: string): boolean {
  return piiViews(input).some(({ text, regexes }) => regexes.some((re) => text.search(re) !== -1));
}

/** Merges the matches of every regex on every view before it replaces any, so one never hides another. */
export function redactPiiString(input: string, maxLength?: number): string {
  const spans: Array<[number, number]> = [];
  for (const { text, regexes, toRaw } of piiViews(input)) {
    for (const re of regexes) {
      for (const m of text.matchAll(re)) {
        spans.push([toRaw(m.index), toRaw(m.index + m[0].length - 1) + 1]);
      }
    }
  }
  spans.sort((a, b) => a[0] - b[0]);

  let out = '';
  let pos = 0;
  for (const [start, end] of spans) {
    if (start >= pos) out += input.slice(pos, start) + REDACTED;
    pos = Math.max(pos, end);
  }
  out += input.slice(pos);
  // A replacement can give the text next to it the boundary it needs to match
  out = spans.length > 0 ? redactPiiString(out) : stripNullBytes(out);

  if (typeof maxLength !== 'number') return out;
  const cut = truncateScalars(out, maxLength);
  // The cut can drop the trailing text that kept a value from matching
  return cut === out ? out : truncateScalars(redactPiiString(cut), maxLength);
}

export function isForbiddenKey(rawKey: string): boolean {
  const key = stripNullBytes(rawKey);
  if (key.length === 0 || truncateScalars(key, MAX_PROP_KEY_LENGTH) !== key) return true;
  const lower = key.toLowerCase();
  if (FORBIDDEN_EXACT_KEYS.has(lower)) return true;
  if (COMPOUND_PII_KEY_RE.test(lower)) return true;
  if (containsPiiValue(rawKey)) return true;
  return false;
}

export function sanitizeProps(raw?: Record<string, unknown>): AnalyticsProps | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: AnalyticsProps = {};
  let count = 0;

  for (const [rawKey, rawVal] of Object.entries(raw)) {
    if (count >= MAX_PROPS) break;
    const key = stripNullBytes(rawKey);
    if (isForbiddenKey(rawKey)) continue;

    if (typeof rawVal === 'string') {
      out[key] = redactPiiString(rawVal, MAX_PROP_VALUE_LENGTH);
      count++;
    } else if (typeof rawVal === 'number') {
      if (Number.isFinite(rawVal)) {
        out[key] = rawVal;
        count++;
      }
    } else if (typeof rawVal === 'boolean') {
      out[key] = rawVal;
      count++;
    }
  }

  return count > 0 ? out : undefined;
}

export function sanitizePath(raw?: string): string | undefined {
  if (typeof raw !== 'string') return undefined;
  // Inner NULs stay until redaction, because they can bound PII
  let end = raw.length;
  while (end > 0 && /[\s\0]/.test(raw[end - 1])) end--;
  let value = raw.slice(0, end).replace(/^[\s\0]+/, '');
  if (value.length === 0) return undefined;

  // Strip scheme:// or protocol-relative //, plus userinfo@host[:port]; NULs and the tab, CR and LF that URL parsers skip must not hide the scheme
  const schemeMatch = /^(?:[a-zA-Z][a-zA-Z0-9+.\0\t\r\n-]*:[\0\t\r\n]*)?\/[\0\t\r\n]*\//.exec(value);
  if (schemeMatch) {
    const afterScheme = value.slice(schemeMatch[0].length);
    const pathStart = afterScheme.search(/[/?#]/);
    if (pathStart === -1) {
      value = '/';
    } else if (afterScheme[pathStart] === '/') {
      value = afterScheme.slice(pathStart);
    } else {
      value = '/';
    }
  }

  // Strip ?query and #fragment
  const qIdx = value.indexOf('?');
  if (qIdx !== -1) value = value.slice(0, qIdx);
  const hIdx = value.indexOf('#');
  if (hIdx !== -1) value = value.slice(0, hIdx);

  if (value.length === 0) value = '/';

  // Redact PII per segment
  const clean = redactSegments(value);
  const cut = truncateScalars(clean, MAX_PATH_LENGTH);
  // The cut can drop the trailing text that kept a segment from matching
  return cut === clean ? clean : truncateScalars(redactSegments(cut), MAX_PATH_LENGTH);
}

function redactSegments(path: string): string {
  return path
    .split('/')
    .map((seg) => redactPiiString(seg))
    .join('/');
}

export function sanitizeUtm(raw?: UtmParams): UtmParams | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const allowed: Array<keyof UtmParams> = ['source', 'medium', 'campaign', 'term', 'content'];
  const out: UtmParams = {};
  let hasAny = false;
  for (const key of allowed) {
    const v = raw[key];
    if (typeof v === 'string') {
      const cleaned = redactPiiString(v, MAX_PROP_VALUE_LENGTH).trim();
      if (cleaned.length > 0) {
        out[key] = cleaned;
        hasAny = true;
      }
    }
  }
  return hasAny ? out : undefined;
}

export function sanitizeSubjectId(raw?: string | null): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = stripNullBytes(raw).trim();
  if (cleaned.length === 0 || containsPiiValue(raw)) return undefined;
  const cut = truncateScalars(cleaned, MAX_SUBJECT_ID_LENGTH);
  // The cut can drop the trailing text that kept a value from matching
  return containsPiiValue(cut) ? undefined : cut;
}

export function utf8ByteLength(input: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(input).length;
  }
  let bytes = 0;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code <= 0x7f) bytes += 1;
    else if (code <= 0x7ff) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
}
