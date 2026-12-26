export type ConsentState = 'granted' | 'denied' | 'unknown';

export type PropValue = string | number | boolean;

export type AnalyticsProps = Record<string, PropValue>;

export interface UtmParams {
  source?: string;
  medium?: string;
  campaign?: string;
  term?: string;
  content?: string;
}

export interface EventSubject {
  anon_id?: string;
  user_id?: string;
}

export interface AnalyticsEvent {
  event_id: string;
  name: string;
  occurred_at: string;
  subject: EventSubject;
  path?: string;
  utm?: UtmParams;
  props?: AnalyticsProps;
}

export interface AnalyticsEnvelope {
  app: string;
  consent: ConsentState;
  sent_at?: string;
  events: AnalyticsEvent[];
}

export interface TransportResult {
  ok: boolean;
  status?: number;
  retryable?: boolean;
}

export interface AnalyticsTransport {
  send(envelope: AnalyticsEnvelope): Promise<TransportResult>;
  setConsent?(consent: ConsentState): void;
}

export interface AnalyticsConfig {
  app: string;
  transports: AnalyticsTransport[];
  consent?: ConsentState;
  anonId?: string;
  userId?: string | null;
  utm?: UtmParams;
  maxQueueSize?: number;
  maxBatchEvents?: number;
  maxBatchBytes?: number;
  maxRetries?: number;
  baseRetryDelayMs?: number;
  jitterRatio?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  random?: () => number;
}
