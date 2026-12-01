// F-108 YojiRig motion: pure timing rules plus a tiny scheduler. Both YojiRig.svelte and react/YojiRig.tsx
// drive the eyes through createYojiMotion(), so blink, gaze and glance timing is one implementation.
// The RNG and the timer functions are injectable so tests run without real randomness or waits.

export const BLINK_MIN_MS = 3200;
export const BLINK_MAX_MS = 5800;
/** One close-open blink: the blink state lasts 140ms while the CSS keyframe runs scaleY 1 -> 0.08 -> 1. */
export const BLINK_MS = 140;
export const DOUBLE_BLINK_CHANCE = 0.2;
export const DOUBLE_BLINK_GAP_MS = 180;
export const SACCADE_MIN_MS = 4000;
export const SACCADE_MAX_MS = 6000;
/** Gaze offset limit in screen px; the renderers convert it to view-box units for the rig size. */
export const GAZE_MAX = 3.5;
export const GLANCE_MIN_DEG = 15;
export const GLANCE_MAX_DEG = 20;
export const GLANCE_HOLD_MS = 1200;
export const HOP_MS = 320;
export const MORPH_MS = 180;
/** Sleepy breathing cycle (scale 0.97 <-> 1.03). */
export const BREATHE_MS = 3400;

const between = (rng, lo, hi) => lo + rng() * (hi - lo);
const clamp1 = (v) =>
  Math.max(-GAZE_MAX, Math.min(GAZE_MAX, Number.isFinite(v) ? v : 0));

export const nextBlinkDelay = (rng = Math.random) =>
  between(rng, BLINK_MIN_MS, BLINK_MAX_MS);
export const isDoubleBlink = (rng = Math.random) => rng() < DOUBLE_BLINK_CHANCE;
export const nextSaccadeDelay = (rng = Math.random) =>
  between(rng, SACCADE_MIN_MS, SACCADE_MAX_MS);
export const clampGaze = (x, y) => ({ x: clamp1(x), y: clamp1(y) });

export function saccadeTarget(rng = Math.random) {
  return clampGaze(
    between(rng, -GAZE_MAX, GAZE_MAX),
    between(rng, -GAZE_MAX, GAZE_MAX) * 0.6,
  );
}

/** Pointer follow: (dx, dy) is the pointer's offset from the rig centre in px, reach the distance that maps to full gaze. */
export function gazeToward(dx, dy, reach = 240) {
  return clampGaze((dx / reach) * GAZE_MAX, (dy / reach) * GAZE_MAX);
}

/** Thinking glance: up and to one side, 15-20 degrees above horizontal. Never down, never a circle. */
export function thinkingGlance(side, rng = Math.random) {
  const a = (between(rng, GLANCE_MIN_DEG, GLANCE_MAX_DEG) * Math.PI) / 180;
  const dir = side === "up-left" ? -1 : 1;
  return {
    side: dir < 0 ? "up-left" : "up-right",
    ...clampGaze(dir * GAZE_MAX * Math.cos(a), -GAZE_MAX * Math.sin(a)),
  };
}

export function prefersReducedMotion(win = globalThis.window) {
  return Boolean(win?.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

/**
 * Scheduler for one rig. onChange receives { blink, x, y, hop } on every change.
 * Reduced motion: no blink, no saccade, no pointer follow, no hop; thinking holds a still up-right glance.
 */
export function createYojiMotion({
  mood = "idle",
  reducedMotion = false,
  rng = Math.random,
  setTimer = globalThis.setTimeout,
  clearTimer = globalThis.clearTimeout,
  onChange = () => {},
} = {}) {
  const state = { blink: false, x: 0, y: 0, hop: false };
  const timers = new Set();
  let running = false;
  let saccadeTimer = null;

  const emit = () => onChange({ ...state });
  const later = (ms, fn) => {
    const id = setTimer(() => {
      timers.delete(id);
      if (running) fn();
    }, ms);
    timers.add(id);
    return id;
  };
  const cancel = (id) => {
    if (id == null) return;
    clearTimer(id);
    timers.delete(id);
  };
  const setGaze = ({ x, y }) => {
    state.x = x;
    state.y = y;
    emit();
  };

  const blinkOnce = (then) => {
    state.blink = true;
    emit();
    later(BLINK_MS, () => {
      state.blink = false;
      emit();
      then();
    });
  };
  const scheduleBlink = () =>
    later(nextBlinkDelay(rng), () => {
      const twice = isDoubleBlink(rng);
      blinkOnce(() =>
        twice
          ? later(DOUBLE_BLINK_GAP_MS, () => blinkOnce(scheduleBlink))
          : scheduleBlink(),
      );
    });
  const scheduleSaccade = () => {
    saccadeTimer = later(nextSaccadeDelay(rng), () => {
      setGaze(
        state.x === 0 && state.y === 0 ? saccadeTarget(rng) : { x: 0, y: 0 },
      );
      scheduleSaccade();
    });
  };
  const glance = (side) => {
    setGaze(thinkingGlance(side, rng));
    later(GLANCE_HOLD_MS, () =>
      glance(side === "up-right" ? "up-left" : "up-right"),
    );
  };

  return {
    start() {
      if (running) return;
      running = true;
      if (reducedMotion) {
        if (mood === "thinking") setGaze(thinkingGlance("up-right", () => 0));
        return;
      }
      scheduleBlink();
      if (mood === "cheer") this.hop();
      if (mood === "thinking") glance("up-right");
      else scheduleSaccade();
    },
    stop() {
      running = false;
      for (const id of timers) clearTimer(id);
      timers.clear();
    },
    /** Pointer follow; ignored under reduced motion and while thinking (the glance owns the eyes). */
    pointAt(dx, dy) {
      if (!running || reducedMotion || mood === "thinking") return;
      cancel(saccadeTimer);
      setGaze(gazeToward(dx, dy));
      scheduleSaccade();
    },
    /** One 320ms squash-and-stretch hop: on tap, and once when the cheer mood starts. */
    hop() {
      if (!running || reducedMotion || state.hop) return;
      state.hop = true;
      emit();
      later(HOP_MS, () => {
        state.hop = false;
        emit();
      });
    },
    get state() {
      return { ...state };
    },
  };
}
