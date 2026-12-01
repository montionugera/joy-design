import test from "node:test";
import assert from "node:assert";
import {
  BLINK_MIN_MS,
  BLINK_MAX_MS,
  DOUBLE_BLINK_GAP_MS,
  GAZE_MAX,
  GLANCE_HOLD_MS,
  HOP_MS,
  nextBlinkDelay,
  isDoubleBlink,
  nextSaccadeDelay,
  clampGaze,
  gazeToward,
  saccadeTarget,
  thinkingGlance,
  prefersReducedMotion,
  createYojiMotion,
} from "../src/yoji-motion.js";

/** Fake clock: timers run in due order when advanced. */
function clock() {
  let now = 0;
  let seq = 0;
  const due = new Map();
  return {
    setTimer: (fn, ms) => {
      due.set(++seq, { at: now + ms, fn });
      return seq;
    },
    clearTimer: (id) => due.delete(id),
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const next = [...due.entries()].sort(
          (a, b) => a[1].at - b[1].at || a[0] - b[0],
        )[0];
        if (!next || next[1].at > end) break;
        due.delete(next[0]);
        now = next[1].at;
        next[1].fn();
      }
      now = end;
    },
    get pending() {
      return due.size;
    },
    get now() {
      return now;
    },
  };
}
const seq = (...values) => {
  let i = 0;
  return () => values[i++ % values.length];
};

test("blink interval stays inside 3.2-5.8s for any random draw", () => {
  assert.strictEqual(
    nextBlinkDelay(() => 0),
    BLINK_MIN_MS,
  );
  assert.strictEqual(
    nextBlinkDelay(() => 0.999999),
    BLINK_MAX_MS - 0.0026,
  );
  for (let i = 0; i < 500; i++) {
    const d = nextBlinkDelay();
    assert.ok(d >= 3200 && d <= 5800, String(d));
  }
});

test("double blink fires below the 20% draw only", () => {
  assert.strictEqual(
    isDoubleBlink(() => 0.19),
    true,
  );
  assert.strictEqual(
    isDoubleBlink(() => 0.2),
    false,
  );
  assert.strictEqual(
    isDoubleBlink(() => 0.9),
    false,
  );
});

test("saccade every 4-6s, targets inside the gaze box", () => {
  assert.strictEqual(
    nextSaccadeDelay(() => 0),
    4000,
  );
  assert.strictEqual(
    nextSaccadeDelay(() => 1),
    6000,
  );
  for (let i = 0; i < 200; i++) {
    const t = saccadeTarget();
    assert.ok(Math.abs(t.x) <= GAZE_MAX && Math.abs(t.y) <= GAZE_MAX);
  }
});

test("gaze is clamped to +-3.5 on each axis, NaN centres", () => {
  assert.deepStrictEqual(clampGaze(10, -10), { x: 3.5, y: -3.5 });
  assert.deepStrictEqual(clampGaze(1, -2), { x: 1, y: -2 });
  assert.deepStrictEqual(clampGaze(NaN, Infinity), { x: 0, y: 0 });
  assert.deepStrictEqual(gazeToward(10000, -10000), { x: 3.5, y: -3.5 });
  assert.deepStrictEqual(gazeToward(0, 0), { x: 0, y: 0 });
});

test("thinking glance only goes up-right or up-left, 15-20 degrees above horizontal", () => {
  for (const r of [0, 0.5, 0.999]) {
    for (const side of ["up-right", "up-left"]) {
      const g = thinkingGlance(side, () => r);
      assert.strictEqual(g.side, side);
      assert.ok(g.y < 0, "always up");
      assert.ok(
        side === "up-right" ? g.x > 0 : g.x < 0,
        "toward the named side",
      );
      const deg = (Math.atan2(-g.y, Math.abs(g.x)) * 180) / Math.PI;
      assert.ok(deg >= 15 - 1e-9 && deg <= 20 + 1e-9, `${deg} deg`);
    }
  }
  assert.strictEqual(
    thinkingGlance("down").side,
    "up-right",
    "anything else is up-right",
  );
});

test("engine: blinks after the drawn delay for one 140ms close-open, and a double blink follows 180ms later", () => {
  const c = clock();
  const log = [];
  // draws in order: blink delay 0 -> 3200ms, saccade delay 0.5 -> 5000ms, double-blink 0.1 -> yes, then the next delays
  const e = createYojiMotion({
    rng: seq(0, 0.5, 0.1, 0.9),
    setTimer: c.setTimer,
    clearTimer: c.clearTimer,
    onChange: (s) => log.push([c.now, s.blink]),
  });
  e.start();
  c.advance(3199);
  assert.deepStrictEqual(log, [], "nothing before 3.2s");
  c.advance(1);
  assert.deepStrictEqual(log.at(-1), [3200, true]);
  c.advance(140);
  assert.deepStrictEqual(log.at(-1), [3340, false]);
  c.advance(DOUBLE_BLINK_GAP_MS);
  assert.deepStrictEqual(
    log.at(-1),
    [3520, true],
    "second blink after the 180ms gap",
  );
  c.advance(140);
  assert.deepStrictEqual(log.at(-1), [3660, false]);
  e.stop();
  assert.strictEqual(c.pending, 0, "stop clears every timer");
});

test("engine: a single blink when the double-blink draw misses", () => {
  const c = clock();
  const blinks = [];
  const firstThenHigh = (() => {
    let first = true;
    return () => (first ? ((first = false), 0) : 0.9);
  })();
  const e = createYojiMotion({
    rng: firstThenHigh,
    mood: "thinking",
    setTimer: c.setTimer,
    clearTimer: c.clearTimer,
    onChange: (s) => blinks.push(s.blink),
  });
  e.start();
  c.advance(3200 + 140 + DOUBLE_BLINK_GAP_MS + 140);
  assert.strictEqual(blinks.filter((b) => b === true).length, 1);
  e.stop();
});

test("engine: thinking alternates up-right then up-left every 1.2s and ignores the pointer", () => {
  const c = clock();
  const sides = [];
  const e = createYojiMotion({
    mood: "thinking",
    rng: () => 0.5,
    setTimer: c.setTimer,
    clearTimer: c.clearTimer,
    onChange: (s) => sides.push(Math.sign(s.x)),
  });
  e.start();
  assert.strictEqual(e.state.x > 0 && e.state.y < 0, true, "starts up-right");
  c.advance(GLANCE_HOLD_MS);
  assert.ok(e.state.x < 0 && e.state.y < 0, "then up-left");
  c.advance(GLANCE_HOLD_MS);
  assert.ok(e.state.x > 0 && e.state.y < 0, "then up-right again");
  const before = e.state;
  e.pointAt(-500, 500);
  assert.deepStrictEqual(e.state, before);
  e.stop();
});

test("engine: pointer follow is clamped and hop lasts 320ms", () => {
  const c = clock();
  const e = createYojiMotion({
    rng: () => 0.5,
    setTimer: c.setTimer,
    clearTimer: c.clearTimer,
  });
  e.start();
  e.pointAt(5000, -5000);
  assert.deepStrictEqual([e.state.x, e.state.y], [GAZE_MAX, -GAZE_MAX]);
  e.hop();
  assert.strictEqual(e.state.hop, true);
  c.advance(HOP_MS);
  assert.strictEqual(e.state.hop, false);
  e.stop();
});

test("engine under reduced motion: no blink, gaze, saccade or hop timers; thinking holds a still up-right glance", () => {
  const c = clock();
  const changes = [];
  const idle = createYojiMotion({
    reducedMotion: true,
    setTimer: c.setTimer,
    clearTimer: c.clearTimer,
    onChange: (s) => changes.push(s),
  });
  idle.start();
  idle.pointAt(400, 400);
  idle.hop();
  c.advance(60000);
  assert.strictEqual(c.pending, 0, "nothing scheduled");
  assert.deepStrictEqual(changes, [], "never blinks, moves or hops");

  const thinking = createYojiMotion({
    mood: "thinking",
    reducedMotion: true,
    setTimer: c.setTimer,
    clearTimer: c.clearTimer,
  });
  thinking.start();
  const still = thinking.state;
  assert.ok(still.x > 0 && still.y < 0, "static up-right glance");
  c.advance(60000);
  assert.deepStrictEqual(thinking.state, still);
  assert.strictEqual(c.pending, 0);
});

test("prefersReducedMotion reads matchMedia and is false without a window", () => {
  assert.strictEqual(
    prefersReducedMotion({ matchMedia: () => ({ matches: true }) }),
    true,
  );
  assert.strictEqual(
    prefersReducedMotion({ matchMedia: () => ({ matches: false }) }),
    false,
  );
  assert.strictEqual(prefersReducedMotion(undefined), false);
});

test("engine: cheer hops once on start; reduced-motion cheer does not hop", () => {
  const c = clock();
  const e = createYojiMotion({
    mood: "cheer",
    rng: () => 0.5,
    setTimer: c.setTimer,
    clearTimer: c.clearTimer,
  });
  e.start();
  assert.strictEqual(e.state.hop, true);
  c.advance(HOP_MS);
  assert.strictEqual(e.state.hop, false);
  e.stop();
  const calm = createYojiMotion({
    mood: "cheer",
    reducedMotion: true,
    setTimer: c.setTimer,
    clearTimer: c.clearTimer,
  });
  calm.start();
  assert.strictEqual(calm.state.hop, false);
});
