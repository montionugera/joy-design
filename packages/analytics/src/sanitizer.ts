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
// U+0085 is whitespace for joy-signal, not for `\s`
const BEARER_RE = /\bBearer[\s\x85]+[A-Za-z0-9._~+/-]+=*/gi;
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

// Start, 16 NUL runs and end: every pair of these cuts gives a view
const MAX_PAIRED_CUTS = 18;
// shortcut: past those, a value NULs split needs <= 5 cuts between its bounds, or <= 16 within 64 chars; raise if PII hides behind more
const NEAR_CUTS = 5;
const SPLIT_CUTS = 16;
const MAX_SPLIT_LENGTH = 64;
const MAX_TAIL_LENGTH = 512;

interface PiiView {
  text: string;
  regexes: RegExp[];
  /** Index in the raw input of the char at `i` in `text`. */
  toRaw: (i: number) => number;
}

/**
 * The texts to scan for PII. A NUL can bound a match or split one, so besides the raw text
 * this has the NUL-stripped text between cuts (start, NULs, end): every two of the first ones,
 * then only near ones, so the work stays linear in the number of NULs.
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
    else if (cuts[cuts.length - 1] !== kept.length) cuts.push(kept.length);
  }
  if (cuts[cuts.length - 1] !== kept.length) cuts.push(kept.length);

  const clean = stripNullBytes(input);
  const addView = (start: number, end: number): void => {
    const regexes = end - start === clean.length ? PII_VALUE_REGEXES : BOUNDARY_REGEXES;
    views.push({ text: clean.slice(start, end), regexes, toRaw: (i) => kept[start + i] });
  };
  for (const [n, start] of cuts.entries()) {
    if (start === clean.length) break;
    // To the end of the text, for a value that only its start needs a cut to bound
    let tailEnd = clean.length;
    if (n >= MAX_PAIRED_CUTS && start + MAX_TAIL_LENGTH < tailEnd) {
      tailEnd = start + MAX_TAIL_LENGTH;
      // Never split a surrogate pair
      if (/[\uD800-\uDBFF]/.test(clean[tailEnd - 1])) tailEnd--;
    }
    addView(start, tailEnd);

    for (let m = n + 1; m < cuts.length && (m < MAX_PAIRED_CUTS || m - n <= SPLIT_CUTS); m++) {
      const isNear = m < MAX_PAIRED_CUTS || m - n <= NEAR_CUTS || cuts[m] - start <= MAX_SPLIT_LENGTH;
      if (isNear && cuts[m] !== tailEnd) addView(start, cuts[m]);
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

/** Reads the `%HH` byte at `at`, or undefined. NULs inside it are skipped, because they are stripped later. */
function readEscape(input: string, at: number): { byte: number; end: number } | undefined {
  let hex = '';
  for (let i = at; i < input.length; i++) {
    const c = input[i];
    if (c === '\0') continue;
    if (hex === '' ? c !== '%' : !/[0-9A-Fa-f]/.test(c)) return undefined;
    hex += c;
    if (hex.length === 3) return { byte: parseInt(hex.slice(1), 16), end: i + 1 };
  }
  return undefined;
}

/** Reads the percent-encoded UTF-8 scalar at `at`, or undefined when the bytes there are not strict UTF-8. */
function readEncodedScalar(input: string, at: number): { text: string; end: number } | undefined {
  const first = readEscape(input, at);
  if (!first) return undefined;
  let { byte: scalar, end } = first;
  const lead = scalar;
  if (lead >= 0x80) {
    const size = lead >= 0xc2 && lead <= 0xdf ? 2 : lead >= 0xe0 && lead <= 0xef ? 3 : lead >= 0xf0 && lead <= 0xf4 ? 4 : 0;
    if (size === 0) return undefined;
    scalar = lead & (0x7f >> size);
    for (let n = 1; n < size; n++) {
      const next = readEscape(input, end);
      if (!next || (next.byte & 0xc0) !== 0x80) return undefined;
      scalar = (scalar << 6) | (next.byte & 0x3f);
      end = next.end;
    }
    const isOverlong = (size === 3 && scalar < 0x800) || (size === 4 && scalar < 0x10000);
    if (isOverlong || (scalar >= 0xd800 && scalar <= 0xdfff) || scalar > 0x10ffff) return undefined;
  }
  // A NUL inside the escape can still bound PII
  const bound = input.slice(at, end).includes('\0') ? '\0' : '';
  return { text: bound + String.fromCodePoint(scalar), end };
}

/** Decodes one level of percent-encoding, without `decodeURIComponent`: an invalid byte stays as `%HH` and never stops the rest. */
function decodePercent(input: string): string {
  let out = '';
  let pos = 0;
  for (let i = input.indexOf('%'); i !== -1; i = input.indexOf('%', Math.max(pos, i + 1))) {
    const scalar = readEncodedScalar(input, i);
    if (!scalar) continue;
    out += input.slice(pos, i) + scalar.text;
    pos = scalar.end;
  }
  return out + input.slice(pos);
}

const isTrimmed = (c: string): boolean => /[\s\x85\0]/.test(c);

function trimSpace(input: string): string {
  let start = 0;
  let end = input.length;
  while (start < end && isTrimmed(input[start])) start++;
  while (end > start && isTrimmed(input[end - 1])) end--;
  return input.slice(start, end);
}

const MAX_DECODE_PASSES = 8;

/** Decodes every level of percent-encoding, or undefined when some is left after the last pass. */
function decodeFully(input: string): string | undefined {
  let value = input;
  for (let pass = 0; pass <= MAX_DECODE_PASSES; pass++) {
    const decoded = decodePercent(value);
    if (decoded === value) return value;
    value = decoded;
  }
  return undefined;
}

// scheme:// or protocol-relative //; NULs and the tab, CR and LF that URL parsers skip must not hide the scheme
const AUTHORITY_START_RE = /(?:[a-zA-Z][a-zA-Z0-9+.\0\t\r\n-]*:[\0\t\r\n]*)?\/[\0\t\r\n]*\//y;
const DELIMITER_RE = /[/?#]/g;
const QUERY_RE = /[?#]/g;

/** Index of the first match of a global `re` at or after `from`, or the end of the text. */
function findFrom(text: string, re: RegExp, from: number): number {
  re.lastIndex = from;
  return re.exec(text)?.index ?? text.length;
}

/** Idempotent: a path that comes out of here goes through again unchanged. */
export function sanitizePath(raw?: string): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const head = raw.slice(0, findFrom(raw, QUERY_RE, 0));

  // Only an unencoded / ends the authority or a segment: a decoded one can be part of a password or a token
  let text = '';
  const slashes: number[] = [];
  for (const [n, segment] of head.split('/').entries()) {
    const decoded = decodeFully(segment);
    // It can hide anything, so keep nothing
    if (decoded === undefined) return `/${REDACTED}`;
    if (n > 0) {
      slashes.push(text.length);
      text += '/';
    }
    text += decoded;
  }
  let start = text.search(/[^\s\x85\0]/);
  if (start === -1) return head === raw ? undefined : '/';

  // Drop userinfo@host[:port]. The rest can start with // again.
  const lastAt = text.lastIndexOf('@');
  let next = 0;
  AUTHORITY_START_RE.lastIndex = start;
  while (AUTHORITY_START_RE.test(text)) {
    const from = AUTHORITY_START_RE.lastIndex;
    while (next < slashes.length && slashes[next] < from) next++;
    if (next < slashes.length) start = slashes[next];
    else if (lastAt < from) start = findFrom(text, DELIMITER_RE, from);
    // Every / is encoded, so the password ends at the last @, unless that can be in a ?query: then keep nothing
    else start = findFrom(text, QUERY_RE, from) < lastAt ? text.length : findFrom(text, DELIMITER_RE, lastAt);
    AUTHORITY_START_RE.lastIndex = start;
  }
  const end = findFrom(text, QUERY_RE, start);

  // Redact per unencoded segment. Inner NULs stay until here, because they can bound PII.
  const segments: string[] = [];
  for (const slash of slashes) {
    if (slash < start || slash >= end) continue;
    segments.push(redactPiiString(text.slice(start, slash)));
    start = slash + 1;
  }
  segments.push(redactPiiString(text.slice(start, end)));
  const clean = trimSpace(segments.join('/')) || '/';
  const cut = truncateScalars(clean, MAX_PATH_LENGTH);
  if (cut === clean) return clean;
  // The cut can drop the trailing text that kept a segment from matching, and can end in whitespace
  return trimSpace(truncateScalars(redactSegments(cut), MAX_PATH_LENGTH));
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
      const cleaned = trimSpace(redactPiiString(v, MAX_PROP_VALUE_LENGTH));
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
  const cleaned = trimSpace(stripNullBytes(raw));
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
