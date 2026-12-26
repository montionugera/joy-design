import {
  APP_NAME_RE,
  EVENT_NAME_RE,
  MAX_EVENTS_PER_BATCH,
  MAX_QUEUE_SIZE,
  SAFE_ENVELOPE_BYTES,
  SERVER_ONLY_EVENTS,
  sanitizePath,
  sanitizeProps,
  sanitizeSubjectId,
  sanitizeUtm,
  utf8ByteLength,
} from './sanitizer.js';
import type {
  AnalyticsConfig,
  AnalyticsEnvelope,
  AnalyticsEvent,
  AnalyticsTransport,
  ConsentState,
  EventSubject,
  UtmParams,
} from './types.js';
import { generateUuidV7 } from './uuidv7.js';

interface QueuedItem {
  consent: ConsentState;
  event: AnalyticsEvent;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Clamps a configured limit to 1..max; a missing or NaN limit means max. */
function clampLimit(value: number | undefined, max: number): number {
  const limit = Math.trunc(value ?? max);
  return Number.isNaN(limit) ? max : Math.min(Math.max(limit, 1), max);
}

/** Copy of an event without the fields that need granted consent. */
function scrubEvent(event: AnalyticsEvent): AnalyticsEvent {
  const { utm: _utm, ...rest } = event;
  const { anon_id: _anonId, ...subject } = event.subject;
  return { ...rest, subject };
}

export class JoyAnalyticsClient {
  private readonly app: string;
  private readonly transports: AnalyticsTransport[];
  private readonly maxQueueSize: number;
  private readonly maxBatchEvents: number;
  private readonly maxBatchBytes: number;
  private readonly maxRetries: number;
  private readonly baseRetryDelayMs: number;
  private readonly jitterRatio: number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly now: () => number;
  private readonly random: () => number;

  private consent: ConsentState;
  private anonId?: string;
  private userId?: string;
  private utm?: UtmParams;
  private queue: QueuedItem[] = [];
  /** Counts revocations, so a batch taken before one stays downgraded after a re-grant. */
  private revocationEpoch = 0;
  private flushChain: Promise<void> = Promise.resolve();

  constructor(config: AnalyticsConfig) {
    if (!APP_NAME_RE.test(config.app)) {
      throw new Error(`Invalid analytics app name: ${config.app}`);
    }
    this.app = config.app;
    this.transports = [...config.transports];
    this.consent = config.consent ?? 'unknown';
    this.anonId = sanitizeSubjectId(config.anonId);
    this.userId = sanitizeSubjectId(config.userId);
    this.utm = sanitizeUtm(config.utm);
    this.maxQueueSize = clampLimit(config.maxQueueSize, MAX_QUEUE_SIZE);
    this.maxBatchEvents = clampLimit(config.maxBatchEvents, MAX_EVENTS_PER_BATCH);
    this.maxBatchBytes = clampLimit(config.maxBatchBytes, SAFE_ENVELOPE_BYTES);
    this.maxRetries = config.maxRetries ?? 3;
    this.baseRetryDelayMs = config.baseRetryDelayMs ?? 250;
    this.jitterRatio = config.jitterRatio ?? 0.2;
    this.sleep = config.sleep ?? defaultSleep;
    this.now = config.now ?? (() => Date.now());
    this.random = config.random ?? (() => Math.random());
  }

  getConsent(): ConsentState {
    return this.consent;
  }

  getQueueLength(): number {
    return this.queue.length;
  }

  identify(userId: string | null): void {
    if (userId === null) {
      this.userId = undefined;
      return;
    }
    this.userId = sanitizeSubjectId(userId);
  }

  setAnonId(anonId: string | null): void {
    if (anonId === null) {
      this.anonId = undefined;
      return;
    }
    this.anonId = sanitizeSubjectId(anonId);
  }

  setUtm(utm?: UtmParams): void {
    this.utm = sanitizeUtm(utm);
  }

  setConsent(next: ConsentState): void {
    this.consent = next;
    if (next !== 'granted') {
      this.revocationEpoch++;
      // Scrub anon_id and utm on all queued events and downgrade queued consent so
      // nothing leaks them or hits GA4 once consent is revoked.
      for (const item of this.queue) {
        item.consent = next;
        item.event = scrubEvent(item.event);
      }
    }
    for (const transport of this.transports) {
      try {
        transport.setConsent?.(next);
      } catch {
        // Fail-silent: siblings must still receive the consent change
      }
    }
  }

  track(name: string, rawProps?: Record<string, unknown>, rawPath?: string): AnalyticsEvent | null {
    if (typeof name !== 'string' || !EVENT_NAME_RE.test(name)) {
      return null;
    }
    if (SERVER_ONLY_EVENTS.has(name)) {
      return null;
    }

    const tsMs = this.now();
    // Caller getters run in here and may call setConsent(), so sanitize before reading consent state
    const cleanPath = sanitizePath(rawPath);
    const cleanProps = sanitizeProps(rawProps);

    const subject: EventSubject = {};
    if (this.consent === 'granted' && this.anonId) {
      subject.anon_id = this.anonId;
    }
    if (this.userId) {
      subject.user_id = this.userId;
    }

    const event: AnalyticsEvent = {
      event_id: generateUuidV7(tsMs),
      name,
      occurred_at: new Date(tsMs).toISOString(),
      subject,
    };

    if (cleanPath !== undefined) {
      event.path = cleanPath;
    }

    if (this.consent === 'granted' && this.utm) {
      event.utm = { ...this.utm };
    }

    if (cleanProps !== undefined) {
      event.props = cleanProps;
    }

    // Drop single event that exceeds the safe UTF-8 envelope cap fail-silent
    const singleEnvelope = this.buildEnvelope(this.consent, [event], new Date(tsMs).toISOString());
    if (utf8ByteLength(JSON.stringify(singleEnvelope)) > this.maxBatchBytes) {
      return null;
    }

    if (this.queue.length >= this.maxQueueSize) {
      this.queue.splice(0, this.queue.length - this.maxQueueSize + 1);
    }
    this.queue.push({ consent: this.consent, event });
    // Detached copy: a caller mutating it must not bypass the checks above
    return JSON.parse(JSON.stringify(event)) as AnalyticsEvent;
  }

  flush(): Promise<void> {
    this.flushChain = this.flushChain.catch(() => {}).then(() => this.drainQueue());
    return this.flushChain;
  }

  private buildEnvelope(
    consent: ConsentState,
    events: AnalyticsEvent[],
    sentAt: string
  ): AnalyticsEnvelope {
    return { app: this.app, consent, sent_at: sentAt, events };
  }

  private async drainQueue(): Promise<void> {
    while (this.queue.length > 0) {
      const batch = this.takeNextBatch();
      // null means only oversized items were dropped, up to a consent boundary or the end
      if (!batch) continue;
      const batchRevocationEpoch = this.revocationEpoch;
      // Sequential, like Swift and Kotlin: a revoke during one transport's backoff also covers the next ones
      for (const transport of this.transports) {
        try {
          await this.sendWithRetry(transport, batch, batchRevocationEpoch);
        } catch {
          // Fail-silent: a rejecting sleep drops this transport's batch, never its siblings
        }
      }
    }
  }

  private takeNextBatch(): AnalyticsEnvelope | null {
    if (this.queue.length === 0) return null;

    const sentAt = new Date(this.now()).toISOString();
    const batchConsent = this.queue[0].consent;
    const selected: AnalyticsEvent[] = [];

    while (this.queue.length > 0 && selected.length < this.maxBatchEvents) {
      const next = this.queue[0];
      // Never mix consent states in one envelope
      if (next.consent !== batchConsent) break;

      const candidateEvents = [...selected, next.event];
      const candidateEnvelope = this.buildEnvelope(batchConsent, candidateEvents, sentAt);
      const byteSize = utf8ByteLength(JSON.stringify(candidateEnvelope));

      if (byteSize > this.maxBatchBytes) {
        if (selected.length === 0) {
          // Single event exceeds cap; drop fail-silent
          this.queue.shift();
          continue;
        }
        break;
      }

      selected.push(next.event);
      this.queue.shift();
    }

    if (selected.length === 0) return null;
    return this.buildEnvelope(batchConsent, selected, sentAt);
  }

  /** Downgrades and scrubs a granted envelope when consent was revoked after it was built, even if re-granted since. */
  private applyCurrentConsent(
    envelope: AnalyticsEnvelope,
    batchRevocationEpoch: number
  ): AnalyticsEnvelope {
    if (envelope.consent !== 'granted') return envelope;
    if (this.consent === 'granted' && this.revocationEpoch === batchRevocationEpoch) return envelope;
    const consent = this.consent === 'granted' ? 'denied' : this.consent;
    return { ...envelope, consent, events: envelope.events.map(scrubEvent) };
  }

  private async sendWithRetry(
    transport: AnalyticsTransport,
    envelope: AnalyticsEnvelope,
    batchRevocationEpoch: number
  ): Promise<void> {
    let attempt = 0;
    while (true) {
      envelope = this.applyCurrentConsent(envelope, batchRevocationEpoch);
      try {
        const result = await transport.send(envelope);
        if (result.ok || !result.retryable) {
          return;
        }
      } catch {
        // Fail-silent: a throwing transport drops this batch, never its siblings or later flushes
        return;
      }
      if (attempt >= this.maxRetries) {
        return;
      }
      const baseDelay = this.baseRetryDelayMs * Math.pow(2, attempt);
      const jitter = baseDelay * this.jitterRatio * (this.random() * 2 - 1);
      const delay = Math.max(0, Math.round(baseDelay + jitter));
      attempt++;
      if (delay > 0) {
        await this.sleep(delay);
      }
    }
  }
}
