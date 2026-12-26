import { sanitizePath, sanitizeProps } from './sanitizer.js';
import type {
  AnalyticsEnvelope,
  AnalyticsTransport,
  ConsentState,
  TransportResult,
} from './types.js';

export type FetchLike = (
  input: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    keepalive?: boolean;
  }
) => Promise<{ ok: boolean; status: number }>;

export interface JoySignalTransportConfig {
  endpoint: string;
  signalKey: string;
  fetchImpl?: FetchLike;
}

export class JoySignalTransport implements AnalyticsTransport {
  private readonly endpoint: string;
  private readonly signalKey: string;
  private readonly fetchImpl: FetchLike | undefined;

  constructor(config: JoySignalTransportConfig) {
    this.endpoint = config.endpoint;
    this.signalKey = config.signalKey;
    this.fetchImpl = config.fetchImpl;
  }

  async send(envelope: AnalyticsEnvelope): Promise<TransportResult> {
    const fn =
      this.fetchImpl ??
      (typeof globalThis.fetch === 'function'
        ? (globalThis.fetch.bind(globalThis) as unknown as FetchLike)
        : undefined);

    if (!fn) {
      return { ok: false, retryable: false };
    }

    try {
      const res = await fn(this.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Signal-Key': this.signalKey,
        },
        body: JSON.stringify(envelope),
        keepalive: true,
      });

      const status = res.status;
      if (status >= 200 && status < 300) {
        return { ok: true, status, retryable: false };
      }
      if (status === 429 || status >= 500) {
        return { ok: false, status, retryable: true };
      }
      // 400, 401, 403, 413, 422 and other non-retryable 4xx
      return { ok: false, status, retryable: false };
    } catch {
      return { ok: false, retryable: true };
    }
  }
}

export type GtagFn = (
  command: 'event' | 'consent' | 'config' | 'js',
  target: string,
  params?: Record<string, unknown>
) => void;

export interface GA4TransportConfig {
  measurementId?: string;
  gtag?: GtagFn;
}

export class GA4Transport implements AnalyticsTransport {
  private readonly measurementId?: string;
  private readonly injectedGtag?: GtagFn;

  constructor(config: GA4TransportConfig = {}) {
    this.measurementId = config.measurementId;
    this.injectedGtag = config.gtag;
  }

  private resolveGtag(): GtagFn | undefined {
    if (this.injectedGtag) return this.injectedGtag;
    if (typeof globalThis === 'undefined') return undefined;
    const win = (globalThis as { window?: { gtag?: GtagFn } }).window;
    if (!win || typeof win.gtag !== 'function') return undefined;
    return win.gtag;
  }

  setConsent(consent: ConsentState): void {
    const gtag = this.resolveGtag();
    if (!gtag) return;
    const storage = consent === 'granted' ? 'granted' : 'denied';
    try {
      gtag('consent', 'update', {
        analytics_storage: storage,
      });
    } catch {
      // Fail-silent: a broken gtag must never reach app code
    }
  }

  async send(envelope: AnalyticsEnvelope): Promise<TransportResult> {
    // Consent gate: "unknown" is treated identically to "denied"
    if (envelope.consent !== 'granted') {
      return { ok: true, status: 204, retryable: false };
    }

    const gtag = this.resolveGtag();
    if (!gtag) {
      // SSR or gtag not loaded: fail-silent no-op
      return { ok: true, status: 204, retryable: false };
    }

    let ok = true;
    for (const ev of envelope.events) {
      const cleanProps = sanitizeProps(ev.props as Record<string, unknown> | undefined) ?? {};
      const cleanPath = sanitizePath(ev.path);
      const params: Record<string, unknown> = {
        ...cleanProps,
      };
      if (cleanPath) params.page_path = cleanPath;
      if (this.measurementId) params.send_to = this.measurementId;
      try {
        gtag('event', ev.name, params);
      } catch {
        ok = false;
      }
    }

    // Never retryable: a retry would double-count the events gtag already accepted
    return ok ? { ok, status: 200, retryable: false } : { ok, retryable: false };
  }
}
