import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  JoyAnalyticsClient,
  JoySignalTransport,
  GA4Transport,
  installAutoTrack,
  sanitizeProps,
  sanitizePath,
  sanitizeSubjectId,
  containsPiiValue,
  redactPiiString,
  isForbiddenKey,
  utf8ByteLength,
  SAFE_ENVELOPE_BYTES,
  MAX_QUEUE_SIZE,
  MAX_EVENTS_PER_BATCH,
} from '../dist/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const piiFixtures = JSON.parse(
  fs.readFileSync(path.join(repoRoot, 'packages/contracts/schemas/analytics-pii-fixtures.json'), 'utf8')
);
const eventCatalog = JSON.parse(
  fs.readFileSync(path.join(repoRoot, 'packages/contracts/schemas/analytics-event-catalog.json'), 'utf8')
);
const wireSchema = JSON.parse(
  fs.readFileSync(path.join(repoRoot, 'packages/contracts/schemas/analytics-wire-envelope.schema.json'), 'utf8')
);

const UUIDV7_RE = new RegExp(wireSchema.properties.events.items.properties.event_id.pattern);
const APP_RE = new RegExp(wireSchema.properties.app.pattern);
const NAME_RE = new RegExp(wireSchema.properties.events.items.properties.name.pattern);
const ALLOWED_ENVELOPE_KEYS = new Set(Object.keys(wireSchema.properties));
const ALLOWED_EVENT_KEYS = new Set(Object.keys(wireSchema.properties.events.items.properties));
const ALLOWED_SUBJECT_KEYS = new Set(
  Object.keys(wireSchema.properties.events.items.properties.subject.properties)
);
const ALLOWED_UTM_KEYS = new Set(
  Object.keys(wireSchema.properties.events.items.properties.utm.properties)
);

function assertMatchesWireSchema(envelope) {
  assert.equal(typeof envelope, 'object');
  for (const k of Object.keys(envelope)) {
    assert.ok(ALLOWED_ENVELOPE_KEYS.has(k), `unexpected envelope key: ${k}`);
  }
  assert.match(envelope.app, APP_RE);
  assert.ok(['granted', 'denied', 'unknown'].includes(envelope.consent));
  assert.ok(Array.isArray(envelope.events));
  assert.ok(envelope.events.length >= 1 && envelope.events.length <= 100);
  assert.ok(
    utf8ByteLength(JSON.stringify(envelope)) <= SAFE_ENVELOPE_BYTES,
    `envelope byte size exceeded ${SAFE_ENVELOPE_BYTES}`
  );
  for (const ev of envelope.events) {
    for (const k of Object.keys(ev)) {
      assert.ok(ALLOWED_EVENT_KEYS.has(k), `unexpected event key: ${k}`);
    }
    assert.match(ev.event_id, UUIDV7_RE);
    assert.match(ev.name, NAME_RE);
    assert.ok(!Number.isNaN(Date.parse(ev.occurred_at)), 'occurred_at must be valid RFC3339');
    assert.equal(typeof ev.subject, 'object');
    for (const k of Object.keys(ev.subject)) {
      assert.ok(ALLOWED_SUBJECT_KEYS.has(k), `unexpected subject key: ${k}`);
      assert.ok(ev.subject[k].length >= 1 && ev.subject[k].length <= 128);
    }
    if (ev.path !== undefined) {
      assert.ok(ev.path.length <= 512);
    }
    for (const k of Object.keys(ev.utm ?? {})) {
      assert.ok(ALLOWED_UTM_KEYS.has(k), `unexpected utm key: ${k}`);
    }
    if (ev.props !== undefined) {
      const entries = Object.entries(ev.props);
      assert.ok(entries.length <= 20);
      for (const [pk, pv] of entries) {
        assert.ok(pk.length >= 1 && pk.length <= 64);
        assert.ok(['string', 'number', 'boolean'].includes(typeof pv));
        if (typeof pv === 'string') {
          assert.ok(pv.length <= 256);
        }
      }
    }
  }
}

test('BC1: PII sanitizer matches shared analytics-pii-fixtures.json across JoySignalTransport and GA4Transport', async () => {
  // Direct prop cases
  for (const c of piiFixtures.prop_cases) {
    assert.deepEqual(sanitizeProps(c.input), c.expected, `prop case ${c.id}`);
  }

  // All forbidden exact and compound keys must be dropped
  for (const k of [...piiFixtures.forbidden_exact_keys, ...piiFixtures.forbidden_compound_keys]) {
    const out = sanitizeProps({ [k]: 'safe_val', plan: 'pro' });
    assert.deepEqual(out, { plan: 'pro' }, `expected forbidden key "${k}" to be dropped`);
  }

  // Allowed keys must survive
  for (const k of piiFixtures.allowed_keys) {
    const out = sanitizeProps({ [k]: 'ok' });
    assert.deepEqual(out, { [k]: 'ok' }, `expected allowed key "${k}" to survive`);
  }

  // Path cases
  for (const pc of piiFixtures.path_cases) {
    assert.equal(sanitizePath(pc.input), pc.expected ?? undefined, `path case ${pc.id}`);
  }

  // Subject IDs carrying PII are dropped whole; clean IDs pass through
  for (const sc of piiFixtures.subject_cases) {
    assert.equal(sanitizeSubjectId(sc.input), sc.expected ?? undefined, `subject case ${sc.id}`);
  }

  for (const vc of piiFixtures.pii_value_cases) {
    assert.equal(containsPiiValue(vc.input), vc.expected, `pii value case ${vc.id}`);
  }

  // End-to-end through JoySignalTransport AND GA4Transport
  const signalPayloads = [];
  const ga4Calls = [];

  const signalTransport = new JoySignalTransport({
    endpoint: 'https://signal.joymify.com/v1/events',
    signalKey: 'sk_test_123',
    fetchImpl: async (url, init) => {
      assert.equal(url, 'https://signal.joymify.com/v1/events');
      assert.equal(init.method, 'POST');
      assert.equal(init.keepalive, true);
      assert.equal(init.headers['X-Signal-Key'], 'sk_test_123');
      assert.equal(init.headers['Content-Type'], 'application/json');
      signalPayloads.push(JSON.parse(init.body));
      return { ok: true, status: 202 };
    },
  });

  const ga4Transport = new GA4Transport({
    measurementId: 'G-TEST1234',
    gtag: (cmd, target, params) => {
      ga4Calls.push({ cmd, target, params });
    },
  });

  const client = new JoyAnalyticsClient({
    app: 'joy-portal',
    consent: 'granted',
    anonId: 'anon-1',
    transports: [signalTransport, ga4Transport],
  });

  const bc1Case = piiFixtures.prop_cases[0];
  client.track('cta_click', bc1Case.input, piiFixtures.path_cases[0].input);
  await client.flush();

  assert.equal(signalPayloads.length, 1);
  assertMatchesWireSchema(signalPayloads[0]);
  assert.deepEqual(signalPayloads[0].events[0].props, bc1Case.expected);
  assert.equal(signalPayloads[0].events[0].path, piiFixtures.path_cases[0].expected);

  assert.equal(ga4Calls.length, 1);
  assert.equal(ga4Calls[0].cmd, 'event');
  assert.equal(ga4Calls[0].target, 'cta_click');
  assert.deepEqual(ga4Calls[0].params, {
    ...bc1Case.expected,
    page_path: piiFixtures.path_cases[0].expected,
    send_to: 'G-TEST1234',
  });
});

test('SERVER_ONLY_EVENTS are dropped and $exposure is allowed', async () => {
  const sent = [];
  const client = new JoyAnalyticsClient({
    app: 'quant-fe',
    consent: 'granted',
    transports: [
      {
        send: async (env) => {
          sent.push(env);
          return { ok: true, status: 202 };
        },
      },
    ],
  });

  for (const name of eventCatalog.server_only_events) {
    assert.equal(client.track(name, { plan: 'pro' }), null, `server-only ${name} must be dropped`);
  }
  assert.equal(client.track('Invalid-Name'), null);
  assert.ok(client.track('$exposure', { experiment: 'hero_v2', variant: 'b' }));
  await client.flush();

  assert.equal(sent.length, 1);
  assertMatchesWireSchema(sent[0]);
  assert.equal(sent[0].events.length, 1);
  assert.equal(sent[0].events[0].name, '$exposure');
});

test('BC2: 64 KiB byte cap splits multi-event Unicode batches <= 60,000 B and drops single > 60,000 B event fail-silent', async () => {
  const sent = [];
  const client = new JoyAnalyticsClient({
    app: 'joy-coach',
    consent: 'granted',
    anonId: 'anon-unicode',
    transports: [
      {
        send: async (env) => {
          sent.push(env);
          return { ok: true, status: 202 };
        },
      },
    ],
  });

  // Each Thai character is 3 UTF-8 bytes; 20 props * 250 Thai chars = ~15,000 UTF-8 bytes per event
  // 15 events = ~225,000 UTF-8 bytes (> 65,536 B) -> must split into multiple envelopes each <= 60,000 B
  const thaiVal = 'ก'.repeat(250);
  const bigProps = {};
  for (let i = 0; i < 20; i++) {
    bigProps[`prop_${i}`] = thaiVal;
  }

  let totalRawBytes = 0;
  for (let i = 0; i < 15; i++) {
    const ev = client.track('feature_used', { ...bigProps, prop_0: `${i}_${'ก'.repeat(240)}` }, '/th/coach');
    assert.ok(ev);
    totalRawBytes += utf8ByteLength(JSON.stringify(ev));
  }
  assert.ok(totalRawBytes > 65536, `expected > 65536 total bytes, got ${totalRawBytes}`);

  await client.flush();
  assert.ok(sent.length > 1, 'expected batch to split into multiple envelopes');
  let totalDelivered = 0;
  for (const env of sent) {
    assertMatchesWireSchema(env);
    const bytes = utf8ByteLength(JSON.stringify(env));
    assert.ok(bytes <= SAFE_ENVELOPE_BYTES, `envelope bytes ${bytes} > ${SAFE_ENVELOPE_BYTES}`);
    totalDelivered += env.events.length;
  }
  assert.equal(totalDelivered, 15);

  // Single event > maxBatchBytes dropped fail-silent (using custom smaller maxBatchBytes or huge props)
  const smallCapSent = [];
  const smallCapClient = new JoyAnalyticsClient({
    app: 'joy-coach',
    consent: 'granted',
    maxBatchBytes: 500,
    transports: [
      {
        send: async (env) => {
          smallCapSent.push(env);
          return { ok: true, status: 202 };
        },
      },
    ],
  });
  const dropped = smallCapClient.track('feature_used', bigProps);
  assert.equal(dropped, null);
  await smallCapClient.flush();
  assert.equal(smallCapSent.length, 0);
});

test('BC3: Consent transitions scrub queued anon_id/utm, never mix consent states, block GA4, unknown==denied, identify(null)', async () => {
  const signalPayloads = [];
  const ga4Calls = [];

  const signalTransport = {
    send: async (env) => {
      signalPayloads.push(env);
      return { ok: true, status: 202 };
    },
  };
  const ga4Transport = new GA4Transport({
    gtag: (cmd, target, params) => ga4Calls.push({ cmd, target, params }),
  });

  // 1. Default consent is "unknown" -> behaves like "denied" (no anon_id, no utm, GA4 blocked)
  const client = new JoyAnalyticsClient({
    app: 'joy-portal',
    anonId: 'anon-secret',
    userId: 'usr-123',
    utm: { source: 'google', medium: 'cpc' },
    transports: [signalTransport, ga4Transport],
  });

  assert.equal(client.getConsent(), 'unknown');
  client.track('page_view', { step: 1 }, '/');
  await client.flush();

  assert.equal(signalPayloads.length, 1);
  assert.equal(signalPayloads[0].consent, 'unknown');
  assert.equal(signalPayloads[0].events[0].utm, undefined);
  assert.equal(signalPayloads[0].events[0].subject.anon_id, undefined);
  assert.equal(signalPayloads[0].events[0].subject.user_id, 'usr-123');
  assert.equal(ga4Calls.length, 0, 'GA4 must be blocked when consent is unknown');

  // 2. granted -> queue event -> revoke to denied before flush -> anon_id/utm scrubbed & GA4 blocked
  signalPayloads.length = 0;
  ga4Calls.length = 0;

  client.setConsent('granted');
  client.track('cta_click', { cta_id: 'hero' }, '/home');
  client.setConsent('denied');
  await client.flush();

  assert.equal(signalPayloads.length, 1);
  assert.equal(signalPayloads[0].consent, 'denied');
  assert.equal(signalPayloads[0].events[0].utm, undefined);
  assert.equal(signalPayloads[0].events[0].subject.anon_id, undefined);
  // Only consent update calls, zero event calls to GA4
  assert.equal(ga4Calls.filter((c) => c.cmd === 'event').length, 0);

  // 3. Never mix consent states in one envelope: denied queued, then granted queued
  signalPayloads.length = 0;
  ga4Calls.length = 0;
  client.identify(null); // clears user_id
  client.track('page_view', { phase: 'before_grant' }, '/a');
  client.setConsent('granted');
  client.track('page_view', { phase: 'after_grant' }, '/b');
  await client.flush();

  assert.equal(signalPayloads.length, 2, 'must not mix denied and granted in one envelope');
  assert.equal(signalPayloads[0].consent, 'denied');
  assert.equal(signalPayloads[0].events[0].utm, undefined);
  assert.equal(signalPayloads[0].events[0].subject.user_id, undefined);
  assert.equal(signalPayloads[1].consent, 'granted');
  assert.deepEqual(signalPayloads[1].events[0].utm, { source: 'google', medium: 'cpc' });
  for (const env of signalPayloads) assertMatchesWireSchema(env);
  assert.equal(signalPayloads[1].events[0].subject.anon_id, 'anon-secret');
  assert.equal(ga4Calls.filter((c) => c.cmd === 'event').length, 1);
});

test('BC4: Retry semantics (503/429 retry preserves event_id; 400/403/413/422 drop; 202 terminal; queue cap <= 200; serialized flush)', async () => {
  // Retry 503 then 429 then 202 -> preserves exact event_id
  const attempts = [];
  const statuses = [503, 429, 202];
  const transport = new JoySignalTransport({
    endpoint: 'https://signal.joymify.com/v1/events',
    signalKey: 'sk_retry',
    fetchImpl: async (_url, init) => {
      const body = JSON.parse(init.body);
      attempts.push(body.events[0].event_id);
      const status = statuses.shift() ?? 202;
      return { ok: status >= 200 && status < 300, status };
    },
  });

  const client = new JoyAnalyticsClient({
    app: 'joy-portal',
    consent: 'granted',
    transports: [transport],
    baseRetryDelayMs: 1,
    sleep: async () => {},
  });

  const ev = client.track('button_click', { id: 'buy' });
  await client.flush();
  assert.equal(attempts.length, 3);
  assert.equal(attempts[0], ev.event_id);
  assert.equal(attempts[1], ev.event_id);
  assert.equal(attempts[2], ev.event_id);

  // Non-retryable 400, 403, 413, 422 drop immediately (1 attempt each)
  for (const code of [400, 401, 403, 413, 422]) {
    let calls = 0;
    const dropTransport = new JoySignalTransport({
      endpoint: 'https://signal.joymify.com/v1/events',
      signalKey: 'sk_drop',
      fetchImpl: async () => {
        calls++;
        return { ok: false, status: code };
      },
    });
    const c = new JoyAnalyticsClient({
      app: 'joy-portal',
      consent: 'granted',
      transports: [dropTransport],
      baseRetryDelayMs: 1,
      sleep: async () => {},
    });
    c.track('button_click');
    await c.flush();
    assert.equal(calls, 1, `HTTP ${code} must not be retried`);
  }

  // Queue overflow: 350 events capped <= 200 (drops oldest)
  const overflowSent = [];
  const overflowClient = new JoyAnalyticsClient({
    app: 'joy-portal',
    consent: 'granted',
    transports: [
      {
        send: async (env) => {
          overflowSent.push(env);
          return { ok: true, status: 202 };
        },
      },
    ],
  });
  for (let i = 0; i < 350; i++) {
    overflowClient.track('button_click', { idx: i });
  }
  assert.equal(overflowClient.getQueueLength(), MAX_QUEUE_SIZE);

  // Concurrent flush() calls serialize cleanly with zero duplicates
  await Promise.all([overflowClient.flush(), overflowClient.flush(), overflowClient.flush()]);
  const allEvents = overflowSent.flatMap((e) => e.events);
  assert.equal(allEvents.length, 200);
  assert.equal(allEvents[0].props.idx, 150);
  assert.equal(allEvents[199].props.idx, 349);
});

test('installAutoTrack: idempotent, teardown, closest([data-track]), skips disabled/loading, malformed JSON fail-silent', async () => {
  const sent = [];
  const client = new JoyAnalyticsClient({
    app: 'joy-portal',
    consent: 'granted',
    transports: [
      {
        send: async (env) => {
          sent.push(env);
          return { ok: true, status: 202 };
        },
      },
    ],
  });

  // Minimal EventTarget + Element mock
  const listeners = new Map();
  const root = {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatchClick(target) {
      for (const fn of listeners.get('click') ?? []) {
        fn({ target });
      }
    },
  };

  const makeEl = (attrs = {}, classes = []) => ({
    attrs,
    classList: { contains: (c) => classes.includes(c) },
    hasAttribute: (k) => Object.prototype.hasOwnProperty.call(attrs, k),
    getAttribute: (k) => (Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null),
    closest(sel) {
      if (sel === '[data-track]' && this.hasAttribute('data-track')) return this;
      return null;
    },
  });

  const teardown1 = installAutoTrack(client, { root, getPath: () => '/pricing' });
  const teardown2 = installAutoTrack(client, { root, getPath: () => '/pricing' });
  assert.equal(teardown1, teardown2, 'installAutoTrack must be idempotent on same root');
  assert.equal(listeners.get('click').size, 1);

  // Valid button click
  const childOfButton = {
    closest: () =>
      makeEl({
        'data-track': 'cta_click',
        'data-track-props': JSON.stringify({ plan: 'pro', email: 'drop@me.com' }),
      }),
  };
  root.dispatchClick(childOfButton);

  // Disabled button -> skipped
  root.dispatchClick(makeEl({ 'data-track': 'cta_click', disabled: '' }));

  // Loading button -> skipped
  root.dispatchClick(makeEl({ 'data-track': 'cta_click', 'aria-busy': 'true' }, ['joy-button--loading']));

  // Malformed JSON -> fail-silent, still tracks event without crashing
  root.dispatchClick(makeEl({ 'data-track': 'nav_click', 'data-track-props': '{bad json' }));

  // Invalid event name -> fail-silent
  root.dispatchClick(makeEl({ 'data-track': 'NOT VALID!' }));

  await client.flush();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].events.length, 2);
  assert.equal(sent[0].events[0].name, 'cta_click');
  assert.deepEqual(sent[0].events[0].props, { plan: 'pro' });
  assert.equal(sent[0].events[0].path, '/pricing');
  assert.equal(sent[0].events[1].name, 'nav_click');
  assert.equal(sent[0].events[1].props, undefined);

  // Teardown stops listening
  teardown1();
  root.dispatchClick(childOfButton);
  assert.equal(client.getQueueLength(), 0);
});

test('BC-R2-1: utm travels inside events[], never at the envelope root, and is scrubbed on revoke', async () => {
  // Pinned to joy-signal EVENT_BATCH: any other root key is rejected with HTTP 422
  assert.deepEqual(Object.keys(wireSchema.properties).sort(), ['app', 'consent', 'events', 'sent_at']);

  const sent = [];
  const client = new JoyAnalyticsClient({
    app: 'joy-portal',
    consent: 'granted',
    anonId: 'anon_abc123',
    utm: { source: 'newsletter', medium: 'email' },
    transports: [{ send: async (env) => (sent.push(env), { ok: true }) }],
  });

  client.track('page_view');
  client.setUtm({ source: 'google' });
  client.track('page_view');
  await client.flush();
  assertMatchesWireSchema(sent[0]);
  assert.deepEqual(Object.keys(sent[0]).sort(), ['app', 'consent', 'events', 'sent_at']);
  assert.deepEqual(
    sent[0].events.map((e) => e.utm),
    [{ source: 'newsletter', medium: 'email' }, { source: 'google' }]
  );

  client.track('page_view');
  client.track('cta_click');
  client.setConsent('denied');
  await client.flush();
  assertMatchesWireSchema(sent[1]);
  assert.equal(sent[1].events.length, 2);
  for (const ev of sent[1].events) {
    assert.ok(!('utm' in ev) && !('anon_id' in ev.subject));
  }
});

test('BC-R2-2: PII subject IDs never reach the wire via config, identify or setAnonId', async () => {
  const sent = [];
  const client = new JoyAnalyticsClient({
    app: 'joy-portal',
    consent: 'granted',
    anonId: '203.0.113.9',
    userId: 'jane.doe@example.com',
    transports: [{ send: async (env) => (sent.push(env), { ok: true }) }],
  });
  client.track('page_view');
  client.identify('usr_9f8e7d');
  client.setAnonId('anon_abc123');
  client.track('page_view');
  client.identify('+66812345678');
  client.setAnonId('2001:db8::1');
  client.track('page_view');
  await client.flush();
  assert.deepEqual(
    sent[0].events.map((e) => e.subject),
    [{}, { anon_id: 'anon_abc123', user_id: 'usr_9f8e7d' }, {}]
  );
});

test('BC-R2-3: throwing gtag/transport never rejects flush, blocks siblings, or wedges later flushes', async () => {
  const sent = [];
  const consentSeen = [];
  let gtagCalls = 0;
  let throwingCalls = 0;
  const client = new JoyAnalyticsClient({
    app: 'joy-portal',
    consent: 'granted',
    transports: [
      new GA4Transport({
        gtag: () => {
          gtagCalls++;
          throw new Error('gtag_corrupted');
        },
      }),
      {
        send: () => {
          throwingCalls++;
          throw new Error('sync_throw');
        },
        setConsent: () => {
          throw new Error('consent_throw');
        },
      },
      { send: () => Promise.reject(new Error('async_reject')) },
      {
        send: async (env) => (sent.push(env), { ok: true }),
        setConsent: (c) => consentSeen.push(c),
      },
    ],
  });

  client.track('page_view');
  client.track('cta_click');
  await client.flush();
  assert.equal(gtagCalls, 2, 'one bad gtag call must not skip the remaining events');
  assert.equal(throwingCalls, 1, 'a throwing transport drops the batch without retrying');

  client.track('nav_click');
  await client.flush();
  assert.deepEqual(sent.flatMap((e) => e.events.map((ev) => ev.name)), ['page_view', 'cta_click', 'nav_click']);
  assert.equal(client.getQueueLength(), 0);

  const badGa4 = new GA4Transport({
    gtag: () => {
      throw new Error('gtag_corrupted');
    },
  });
  assert.doesNotThrow(() => badGa4.setConsent('denied'));

  client.setConsent('denied');
  assert.deepEqual(consentSeen, ['denied'], 'consent change must reach siblings of a throwing transport');
});

test('BC-R2-3: flush recovers after a drain that rejected', async () => {
  const sent = [];
  let failSleep = true;
  const client = new JoyAnalyticsClient({
    app: 'joy-portal',
    transports: [
      { send: async (env) => (sent.push(env), failSleep ? { ok: false, retryable: true } : { ok: true }) },
    ],
    sleep: async () => {
      throw new Error('sleep_failed');
    },
  });
  client.track('page_view');
  await client.flush().catch(() => {});
  failSleep = false;
  client.track('cta_click');
  await client.flush();
  assert.equal(sent.at(-1).events[0].name, 'cta_click');
  assert.equal(client.getQueueLength(), 0);
});

test('BC-R3-3: consent revoked mid-delivery scrubs every later attempt and transport', async () => {
  const sent = [];
  const ga4Calls = [];
  const statuses = [503, 503, 202];
  // Revoke during the first backoff, re-grant during the second
  const consentDuringBackoff = ['denied', 'granted'];
  const client = new JoyAnalyticsClient({
    app: 'joy-portal',
    consent: 'granted',
    anonId: 'anon_abc',
    userId: 'usr_1',
    utm: { source: 'ads' },
    transports: [
      new JoySignalTransport({
        endpoint: 'https://signal.joymify.com/v1/events',
        signalKey: 'sk_test',
        fetchImpl: async (_url, init) => {
          sent.push(JSON.parse(init.body));
          const status = statuses.shift();
          return { ok: status < 300, status };
        },
      }),
    ],
    sleep: async () => client.setConsent(consentDuringBackoff.shift()),
  });
  const ev = client.track('page_view');
  await client.flush();

  assert.deepEqual(sent.map((e) => e.consent), ['granted', 'denied', 'denied']);
  assert.equal(sent[0].events[0].subject.anon_id, 'anon_abc');
  for (const env of sent.slice(1)) {
    assertMatchesWireSchema(env);
    assert.equal(env.events[0].event_id, ev.event_id);
    assert.deepEqual(env.events[0].subject, { user_id: 'usr_1' });
    assert.ok(!('utm' in env.events[0]));
  }

  // Revoked while transport 1 is sending: transport 2 (GA4) must drop the batch
  const revoking = new JoyAnalyticsClient({
    app: 'joy-portal',
    consent: 'granted',
    transports: [
      {
        send: async () => {
          revoking.setConsent('denied');
          return { ok: true };
        },
      },
      new GA4Transport({ gtag: (cmd) => ga4Calls.push(cmd) }),
    ],
  });
  revoking.track('page_view');
  await revoking.flush();
  assert.deepEqual(ga4Calls.filter((cmd) => cmd === 'event'), []);
});

test('R2-M1: mutating the event returned by track() never reaches the queue', async () => {
  const sent = [];
  const client = new JoyAnalyticsClient({
    app: 'joy-portal',
    consent: 'granted',
    utm: { source: 'ads' },
    transports: [{ send: async (env) => (sent.push(env), { ok: true }) }],
  });
  const ev = client.track('page_view', { plan: 'pro' });
  ev.name = 'user_created';
  ev.subject.anon_id = 'leaked_anon';
  ev.utm.source = 'leak';
  ev.props.email = 'leak@example.com';
  await client.flush();
  const queued = sent[0].events[0];
  assert.equal(queued.name, 'page_view');
  assert.deepEqual([queued.subject, queued.utm, queued.props], [{}, { source: 'ads' }, { plan: 'pro' }]);
});

test('R2-M3: truncation counts Unicode scalars and never splits a surrogate pair', () => {
  const emoji = '\u{1F600}';
  assert.equal(sanitizeProps({ note: 'a' + emoji.repeat(300) }).note, 'a' + emoji.repeat(255));
  assert.equal(sanitizeProps({ note: emoji.repeat(256) }).note, emoji.repeat(256));
  assert.equal(sanitizePath('/' + emoji.repeat(600)), '/' + emoji.repeat(511));
  assert.equal(sanitizeSubjectId('a' + emoji.repeat(200)), 'a' + emoji.repeat(127));
  assert.deepEqual(sanitizeProps({ [emoji.repeat(64)]: 1, [emoji.repeat(65)]: 2 }), { [emoji.repeat(64)]: 1 });
});

test('R2-M4: queue and batch limits are clamped at construction', async () => {
  const run = async (limits) => {
    const sent = [];
    const client = new JoyAnalyticsClient({
      app: 'joy-portal',
      transports: [{ send: async (env) => (sent.push(env.events.length), { ok: true }) }],
      ...limits,
    });
    for (let i = 0; i < 350; i++) client.track('page_view');
    const queued = client.getQueueLength();
    await client.flush();
    return { queued, sent };
  };
  for (const big of [500, Infinity, NaN]) {
    const { queued, sent } = await run({ maxQueueSize: big, maxBatchEvents: big, maxBatchBytes: big });
    assert.equal(queued, MAX_QUEUE_SIZE, `maxQueueSize ${big}`);
    if (big !== 500) assert.deepEqual(sent, [MAX_EVENTS_PER_BATCH, MAX_EVENTS_PER_BATCH]);
  }
  for (const small of [0, -5]) {
    assert.deepEqual(await run({ maxQueueSize: small, maxBatchEvents: small }), { queued: 1, sent: [1] });
    assert.deepEqual(await run({ maxBatchBytes: small }), { queued: 0, sent: [] });
  }
});

test('R2-M5: every utm field requires at least one character, like joy-signal', () => {
  const utm = wireSchema.properties.events.items.properties.utm.properties;
  assert.deepEqual(Object.values(utm).map((f) => f.minLength), [1, 1, 1, 1, 1]);
});

test('R2-L1: a stale installAutoTrack teardown keeps the newer registration', () => {
  const root = new EventTarget();
  const client = new JoyAnalyticsClient({ app: 'joy-portal', transports: [] });
  const stale = installAutoTrack(client, { root });
  stale();
  const current = installAutoTrack(client, { root });
  stale();
  assert.equal(installAutoTrack(client, { root }), current);
  current();
});

test('R3-M1/BC1: revoke then re-grant during T1 backoff keeps the T1 retry, T2 and GA4 denied', async () => {
  for (const revoked of ['denied', 'unknown']) {
    const first = [];
    const second = [];
    const ga4Events = [];
    const statuses = [503, 202];
    const client = new JoyAnalyticsClient({
      app: 'joy-portal',
      consent: 'granted',
      anonId: 'anon_abc',
      userId: 'usr_1',
      utm: { source: 'ads' },
      transports: [
        {
          send: async (env) => {
            first.push(env);
            const status = statuses.shift() ?? 202;
            return { ok: status < 300, status, retryable: status >= 500 };
          },
        },
        { send: async (env) => (second.push(env), { ok: true }) },
        new GA4Transport({ gtag: (cmd, target) => cmd === 'event' && ga4Events.push(target) }),
      ],
      sleep: async () => {
        client.setConsent(revoked);
        client.setConsent('granted');
      },
    });
    client.track('page_view');
    await client.flush();

    assert.deepEqual(first.map((e) => e.consent), ['granted', 'denied']);
    assert.deepEqual(second.map((e) => e.consent), ['denied']);
    for (const env of [first[1], second[0]]) {
      assertMatchesWireSchema(env);
      assert.deepEqual(env.events[0].subject, { user_id: 'usr_1' });
      assert.ok(!('utm' in env.events[0]));
    }
    assert.deepEqual(ga4Events, []);

    // A batch tracked after the re-grant is delivered as granted again
    client.track('cta_click');
    await client.flush();
    assert.equal(second[1].consent, 'granted');
    assert.equal(second[1].events[0].subject.anon_id, 'anon_abc');
    assert.deepEqual(second[1].events[0].utm, { source: 'ads' });
    assert.deepEqual(ga4Events, ['cta_click']);
  }
});

test("G1C-1: re-entrant props getter calling setConsent('denied') during track() never leaks anon_id or utm", async () => {
  const sent = [];
  const client = new JoyAnalyticsClient({
    app: 'joy-portal',
    consent: 'granted',
    anonId: 'anon_abc',
    userId: 'usr_1',
    utm: { source: 'ads' },
    transports: [{ send: async (env) => (sent.push(env), { ok: true }) }],
  });
  const returned = client.track('page_view', {
    get plan() {
      client.setConsent('denied');
      return 'pro';
    },
  });
  await client.flush();

  assert.equal(sent.length, 1);
  assert.equal(sent[0].consent, 'denied');
  for (const ev of [returned, sent[0].events[0]]) {
    assert.deepEqual(ev.subject, { user_id: 'usr_1' });
    assert.ok(!('utm' in ev));
    assert.deepEqual(ev.props, { plan: 'pro' });
  }
});

test('G1C-3: BC3 exact NUL-boundary redaction and spanning Bearer token redaction', () => {
  for (const [input, expected] of [
    ['acct\u00000812345678', 'acct[redacted]'],
    ['081\u00002345678', '[redacted]'],
    ['Bearer tok\u0000ensecret', '[redacted]'],
    ['081\u00002345678 or acct\u00000812345678', '[redacted] or acct[redacted]'],
  ]) {
    assert.equal(containsPiiValue(input), true, JSON.stringify(input));
    assert.equal(redactPiiString(input), expected);
    assert.deepEqual(sanitizeProps({ note: input }), { note: expected });
    assert.equal(sanitizeSubjectId(input), undefined);
  }
  assert.equal(containsPiiValue('clean\u0000value'), false);
  assert.equal(redactPiiString('clean\u0000value'), 'cleanvalue');
  assert.equal(sanitizeSubjectId('usr\u0000_1'), 'usr_1');
  assert.equal(sanitizeSubjectId('\uFEFF usr_1\u0085'), 'usr_1');

  // A raw key is checked before its NULs go; no surviving prop means undefined, not {}
  assert.equal(isForbiddenKey('acct\u00000812345678'), true);
  assert.equal(sanitizeProps({ 'acct\u00000812345678': 'ok' }), undefined);
  assert.deepEqual(sanitizeProps({ 'acct\u00000812345678': 'ok', plan: 'pro' }), { plan: 'pro' });

  for (const [input, expected] of [
    ['/u/acct\u00000812345678', '/u/acct[redacted]'],
    ['http\u0000s://alice:pw@evil.com/x', '/x'],
    ['\u0000 https:\u0000/\u0000/alice:pw@evil.com/x \u0000', '/x'],
    ['/a\u0000b?token=secret', '/ab'],
    ['\u0000 \u0000', undefined],
  ]) {
    assert.equal(sanitizePath(input), expected, JSON.stringify(input));
  }
});

test('G1C-4: sequential drainQueue isolates rejecting sleep from sibling transport', async () => {
  const second = [];
  let firstOk = false;
  const client = new JoyAnalyticsClient({
    app: 'joy-portal',
    consent: 'granted',
    transports: [
      { send: async () => ({ ok: firstOk, retryable: true }) },
      { send: async (env) => (second.push(env.events[0].name), { ok: true }) },
    ],
    sleep: () => Promise.reject(new Error('sleep_failed')),
  });
  client.track('page_view');
  await client.flush();
  assert.deepEqual(second, ['page_view'], 'T2 must receive the batch although T1 sleep rejected');

  firstOk = true;
  client.track('cta_click');
  await client.flush();
  assert.deepEqual(second, ['page_view', 'cta_click']);
  assert.equal(client.getQueueLength(), 0);
});

test('R3-M6/BC6: a truncation that exposes PII is redacted again within the cap', () => {
  const value = redactPiiString('x'.repeat(117) + ' 0812345678ext', 128);
  assert.equal(value, 'x'.repeat(117) + ' [redacted]');
  assert.equal(containsPiiValue(value), false);

  const prop = sanitizeProps({ note: 'x'.repeat(245) + ' 0812345678ext' }).note;
  assert.equal(prop, 'x'.repeat(245) + ' [redacted]');

  const cleanPath = sanitizePath('/' + 'x'.repeat(500) + '/0812345678ext');
  assert.equal(cleanPath, '/' + 'x'.repeat(500) + '/[redacted]');
  assert.equal(containsPiiValue(cleanPath), false);

  // The replacement is longer than the value here, so it must be capped again
  const shortPii = redactPiiString('x'.repeat(120) + ' 1.2.3.4567', 128);
  assert.equal(shortPii, 'x'.repeat(120) + ' [redact');
});

test('G1C-5: BC6 post-truncation sanitizeSubjectId rejection', () => {
  assert.equal(sanitizeSubjectId('x'.repeat(117) + ' 0812345678ext'), undefined);
  assert.equal(sanitizeSubjectId('x'.repeat(200)), 'x'.repeat(128));
});

test('R2-H1/M1: spans of every regex and NUL view merge before any redaction', () => {
  for (const [input, expected] of [
    // The JWT match inside the token must not stop the Bearer match
    ['Bearer tok\u0000eyJa.b.c+tailvalue', '[redacted]'],
    // One NUL bounds the number and another splits it
    ['acct\u0000081\u00002345678', 'acct[redacted]'],
    ['081\u00002345678\u0000abc', '[redacted]abc'],
    ['acct\u0000081\u00002345678\u0000abc', 'acct[redacted]abc'],
    ['\u0000'.repeat(40) + 'acct\u0000\u0000081\u00002345678', 'acct[redacted]'],
    // The Thai number only matches once the +digits before it are redacted
    ['+1234567890123450812345678', '[redacted][redacted]'],
  ]) {
    const label = JSON.stringify(input);
    assert.equal(containsPiiValue(input), true, label);
    assert.equal(redactPiiString(input), expected, label);
    assert.deepEqual(sanitizeProps({ note: input }), { note: expected }, label);
    assert.equal(sanitizeSubjectId(input), undefined, label);
    assert.equal(isForbiddenKey(input), true, label);
  }
});

test('R2-H2: tab, CR and LF never hide a URL scheme and its credentials', () => {
  for (const input of [
    'https:/\u0000\t/alice:pw@localhost/x',
    'https:/\t/alice:pw@localhost/x',
    'ht\ttps://alice:pw@localhost/x',
    'https\r://alice:pw@localhost/x',
    'https:\n//alice:pw@localhost/x',
    '/\r\n/alice:pw@localhost/x',
  ]) {
    assert.equal(sanitizePath(input), '/x', JSON.stringify(input));
  }
});

/** Sanitizes twice, because Swift sanitizes a stored path again when it restores its queue. */
function assertPath(input, expected) {
  const label = JSON.stringify(input);
  assert.equal(sanitizePath(input), expected, label);
  assert.equal(sanitizePath(expected), expected, `second pass of ${label}`);
}

test('BC2: percent-encoded PII, queries and credentials never survive sanitizePath', () => {
  for (const { input, expected } of piiFixtures.path_cases) assertPath(input, expected ?? undefined);
  // Every UTF-8 length decodes
  assertPath('/%41%C3%A9%E0%B8%81%F0%9F%98%80', '/A\u00E9\u0E01\u{1F600}');
  assertPath('/%F5%80%80%80%F4%90%80%80', '/%F5%80%80%80%F4%90%80%80');
  for (const input of ['/%FF%2B66812345678/' + 'x'.repeat(600), '/' + '%20'.repeat(600) + 'x', '/' + 'x '.repeat(400)]) {
    const once = sanitizePath(input);
    assert.ok(once.length <= 512);
    assert.equal(sanitizePath(once), once);
  }
});

test('G1C-1: sanitizePath idempotency on triple-encoded, NUL-reconstructed, and encoded-whitespace URLs', () => {
  const tail = 'x'.repeat(520);
  assertPath('%20https://alice:pw@localhost/x', '/x');
  assertPath('%20%09%00', undefined);
  assertPath('/u/jane%252540example.com', '/u/[redacted]');
  assertPath('/docs%25253Ftoken=sample', '/docs');
  assertPath('/docs%25253Ftoken=sample' + tail, '/docs');
  assertPath('/u/jane%252540example.com/' + tail, '/u/[redacted]/' + tail.slice(0, 498));
  assertPath('/u/jane%\u000040example.com', '/u/[redacted]');
  // 8 passes decode this; one more level is not decoded, so nothing of it is kept
  assertPath('/u/jane%' + '25'.repeat(7) + '40example.com', '/u/[redacted]');
  assertPath('/u/jane%' + '25'.repeat(8) + '40example.com', '/[redacted]');
  assertPath('https:%' + '25'.repeat(8) + '2F/alice:pw@localhost/x', '/[redacted]');
});

const LATE = 'a\u0000'.repeat(20);

test('BC4: PII behind more than 16 NUL runs is redacted', () => {
  for (const [input, expected] of [
    [LATE + 'acct\u0000081\u00002345678', 'a'.repeat(20) + 'acct[redacted]'],
    [['acct', '08', '12', '34', '56', '78', 'z'].join('\0') + 'x\0'.repeat(20) + 'x', 'acct[redacted]z' + 'x'.repeat(21)],
    [['acct', ...'0812345678', 'xyz'].join('\0'), 'acct[redacted]xyz'],
    [LATE + 'acct\u0000081\u00002345678 ' + 'x'.repeat(600), 'a'.repeat(20) + 'acct[redacted] ' + 'x'.repeat(600)],
    // The 512 cap of a tail view falls inside a surrogate pair
    [
      LATE + 'acct\u0000081\u00002345678 ' + '\u{1F600}'.repeat(300),
      'a'.repeat(20) + 'acct[redacted] ' + '\u{1F600}'.repeat(300),
    ],
    // A token longer than the 512 cap that starts at one of the first cuts
    ['acct\0Bearer ' + 't'.repeat(600) + ' x\0'.repeat(20), 'acct[redacted]' + ' x'.repeat(20)],
  ]) {
    assert.equal(containsPiiValue(input), true, JSON.stringify(input));
    assert.equal(redactPiiString(input), expected);
    assert.equal(sanitizeSubjectId(input), undefined);
  }
});

test('G1C-2: late 11-NUL multi-split phone redaction and subject rejection', () => {
  for (const phone of ['0812345678', '081-234-5678']) {
    const input = LATE + ['acct', ...phone, 'xyz'].join('\0');
    assert.equal(containsPiiValue(input), true, phone);
    assert.equal(redactPiiString(input), 'a'.repeat(20) + 'acct[redacted]xyz');
    assert.equal(sanitizeSubjectId(input), undefined);
  }
  const big = ('x'.repeat(63) + '\0').repeat(64);
  const started = performance.now();
  assert.equal(redactPiiString(big), 'x'.repeat(63 * 64));
  const ms = performance.now() - started;
  assert.ok(ms < 500, `4 KB with 64 NULs took ${ms} ms`);
});

test('R2-M1/BC3: an oversized head at a consent boundary never strands the tail in the queue', async () => {
  const sent = [];
  const config = {
    app: 'joy-portal',
    userId: 'usr-1',
    consent: 'denied',
    now: () => Date.UTC(2026, 11, 26, 10),
  };
  const probe = new JoyAnalyticsClient({ ...config, transports: [] }).track('page_view', { plan: 'pro' });
  const envelope = { app: config.app, consent: 'denied', sent_at: probe.occurred_at, events: [probe] };
  const client = new JoyAnalyticsClient({
    ...config,
    maxBatchBytes: utf8ByteLength(JSON.stringify(envelope)),
    transports: [{ send: async (env) => (sent.push(env), { ok: true }) }],
  });
  client.track('page_view', { plan: 'pro' });
  // "unknown" is one byte longer than "denied", so the queued event no longer fits
  client.setConsent('unknown');
  client.setConsent('granted');
  client.track('cta_click');
  assert.equal(client.getQueueLength(), 2);

  await client.flush();
  assert.deepEqual(sent.map((env) => [env.consent, env.events.map((ev) => ev.name)]), [['granted', ['cta_click']]]);
  assert.equal(client.getQueueLength(), 0);
});
