// F-108 YojiRig: the framework-free model. YojiRig.svelte and react/YojiRig.tsx both render rigModel(),
// and scripts/gen-yoji-swift.mjs bakes the same paths into Swift, so the three stay in step.
// Paths use only absolute M/L/C/Z so the Swift side needs no SVG arc maths.

export const SHAPES = Object.freeze([
  "honey",
  "capsule",
  "cloud",
  "drop",
  "squircle",
]);
export const FINISHES = Object.freeze(["flat", "plush"]);
export const COLORS = Object.freeze([
  "honey",
  "cobalt",
  "violet",
  "lime",
  "coral",
]);
export const MOODS = Object.freeze([
  "idle",
  "thinking",
  "cheer",
  "try-again",
  "sleepy",
  "focused",
]);
export const EYE_PRESETS = Object.freeze([
  "neutral",
  "curious",
  "chill",
  "wink",
  "happy",
  "focused",
  "thinking",
  "shy",
  "sleepy",
  "surprised",
  "sparkle",
  "oops",
]);

export const MOOD_EYES = Object.freeze({
  idle: "neutral",
  thinking: "thinking",
  cheer: "happy",
  "try-again": "shy",
  sleepy: "sleepy",
  focused: "focused",
});

/** Layer 3 accessory per mood. Cheer sparkles always show (design §3.3); dots and zZ need showBubble (§3.4). */
export const MOOD_ACCESSORY = Object.freeze({
  thinking: "dots",
  sleepy: "zz",
  cheer: "sparkles",
});

export const SIZE_MIN = 24;
export const SIZE_MAX = 256;
export const SIZE_DEFAULT = 64;

const r1 = (n) => Math.round(n * 100) / 100;
const pt = (x, y) => `${r1(x)} ${r1(y)}`;
const K = 0.5523;

function ellipse(cx, cy, rx, ry) {
  const kx = rx * K;
  const ky = ry * K;
  return [
    `M${pt(cx - rx, cy)}`,
    `C${pt(cx - rx, cy - ky)} ${pt(cx - kx, cy - ry)} ${pt(cx, cy - ry)}`,
    `C${pt(cx + kx, cy - ry)} ${pt(cx + rx, cy - ky)} ${pt(cx + rx, cy)}`,
    `C${pt(cx + rx, cy + ky)} ${pt(cx + kx, cy + ry)} ${pt(cx, cy + ry)}`,
    `C${pt(cx - kx, cy + ry)} ${pt(cx - rx, cy + ky)} ${pt(cx - rx, cy)}Z`,
  ].join("");
}

/** A pill of width w and height h centred on (cx, cy), turned by deg (positive = clockwise). */
function pill(cx, cy, w, h, deg = 0) {
  const r = w / 2;
  const half = Math.max(h / 2 - r, 0);
  const a = (deg * Math.PI) / 180;
  const rot = (x, y) =>
    pt(
      cx + x * Math.cos(a) - y * Math.sin(a),
      cy + x * Math.sin(a) + y * Math.cos(a),
    );
  const k = r * K;
  return [
    `M${rot(-r, -half)}`,
    `C${rot(-r, -half - k)} ${rot(-k, -half - r)} ${rot(0, -half - r)}`,
    `C${rot(k, -half - r)} ${rot(r, -half - k)} ${rot(r, -half)}`,
    `L${rot(r, half)}`,
    `C${rot(r, half + k)} ${rot(k, half + r)} ${rot(0, half + r)}`,
    `C${rot(-k, half + r)} ${rot(-r, half + k)} ${rot(-r, half)}Z`,
  ].join("");
}

const line = (x1, y1, x2, y2) => `M${pt(x1, y1)}L${pt(x2, y2)}`;
const arcUp = (cx, cy, w, h) =>
  `M${pt(cx - w / 2, cy + h / 2)}C${pt(cx - w / 4, cy - h)} ${pt(cx + w / 4, cy - h)} ${pt(cx + w / 2, cy + h / 2)}`;
const halfLid = (cx, cy, rx, ry) =>
  `M${pt(cx - rx, cy)}L${pt(cx + rx, cy)}C${pt(cx + rx, cy + ry * K)} ${pt(cx + rx * K, cy + ry)} ${pt(cx, cy + ry)}C${pt(cx - rx * K, cy + ry)} ${pt(cx - rx, cy + ry * K)} ${pt(cx - rx, cy)}Z`;
function star(cx, cy, r) {
  const i = r * 0.28;
  return `M${pt(cx, cy - r)}C${pt(cx + i * 0.4, cy - i)} ${pt(cx + i, cy - i * 0.4)} ${pt(cx + r, cy)}C${pt(cx + i, cy + i * 0.4)} ${pt(cx + i * 0.4, cy + i)} ${pt(cx, cy + r)}C${pt(cx - i * 0.4, cy + i)} ${pt(cx - i, cy + i * 0.4)} ${pt(cx - r, cy)}C${pt(cx - i, cy - i * 0.4)} ${pt(cx - i * 0.4, cy - i)} ${pt(cx, cy - r)}Z`;
}

// Eyes live in a 0..100 face box (the normalized 0..1 coords, x100). Each eye is a filled shape or a stroked line.
const fill = (d) => Object.freeze({ kind: "fill", d });
const stroke = (d) => Object.freeze({ kind: "line", d });
const L = 30;
const R = 70;
const M = 50;

export const EYES = Object.freeze({
  neutral: [fill(pill(L, M, 13, 38)), fill(pill(R, M, 13, 38))],
  curious: [fill(ellipse(L, M, 13, 13)), fill(ellipse(R, M, 13, 13))],
  chill: [
    stroke(line(L - 10, M, L + 10, M)),
    stroke(line(R - 10, M, R + 10, M)),
  ],
  wink: [
    fill(ellipse(L, M, 11, 12)),
    stroke(line(R - 10, M + 2, R + 10, M - 2)),
  ],
  happy: [stroke(arcUp(L, M, 22, 10)), stroke(arcUp(R, M, 22, 10))],
  focused: [
    fill(pill(L, M + 2, 12, 30, -24)),
    fill(pill(R, M + 2, 12, 30, 24)),
  ],
  thinking: [
    fill(pill(L + 4, M - 4, 13, 38 * 0.85)),
    fill(pill(R + 4, M - 4, 13, 38 * 0.85)),
  ],
  shy: [fill(pill(L, M + 2, 12, 30, 24)), fill(pill(R, M + 2, 12, 30, -24))],
  sleepy: [fill(halfLid(L, M, 12, 9)), fill(halfLid(R, M, 12, 9))],
  surprised: [fill(ellipse(L, M - 2, 15, 18)), fill(ellipse(R, M - 2, 15, 18))],
  sparkle: [fill(star(L, M, 15)), fill(star(R, M, 15))],
  oops: [fill(ellipse(L, M + 4, 9, 9)), fill(pill(R, M - 3, 14, 34, 14))],
});

// Bodies in a 100x100 view box, with the square face box their eyes are drawn into.
export const BODIES = Object.freeze({
  honey: {
    shine: ellipse(34, 27, 9, 5),
    d: "M50 12C77 12 90 30 90 54C90 77 73 90 50 90C27 90 10 77 10 54C10 30 23 12 50 12Z",
    face: { x: 24, y: 32, s: 52 },
  },
  capsule: {
    shine: ellipse(30, 34, 8, 4),
    d: "M36 24L64 24C80 24 92 37 92 52C92 67 80 80 64 80L36 80C20 80 8 67 8 52C8 37 20 24 36 24Z",
    face: { x: 22, y: 26, s: 56 },
  },
  cloud: {
    shine: ellipse(40, 32, 7, 4),
    d: "M26 86C14 86 6 77 9 66C2 60 4 46 15 44C14 31 28 22 40 27C46 14 66 14 72 27C85 24 96 36 92 48C99 56 97 71 86 75C85 83 77 88 68 86Z",
    face: { x: 24, y: 34, s: 52 },
  },
  drop: {
    shine: ellipse(45, 34, 3.5, 6),
    d: "M50 10C58 10 90 62 90 74C90 86 76 92 50 92C24 92 10 86 10 74C10 62 42 10 50 10Z",
    face: { x: 26, y: 44, s: 48 },
  },
  squircle: {
    shine: ellipse(28, 24, 8, 4.5),
    d: "M50 12C82 12 88 18 88 50C88 82 82 88 50 88C18 88 12 82 12 50C12 18 18 12 50 12Z",
    face: { x: 22, y: 26, s: 56 },
  },
});

export const ZZ = [
  line(74, 14, 82, 14) + line(82, 14, 74, 22) + line(74, 22, 82, 22),
  line(86, 4, 92, 4) + line(92, 4, 86, 10) + line(86, 10, 92, 10),
];
export const SPARKLES = [star(12, 18, 6), star(90, 22, 5), star(88, 84, 4)];

const pick = (list, value, fallback) =>
  list.includes(value) ? value : fallback;

export function clampRigSize(size) {
  const n = Number(size);
  if (!Number.isFinite(n)) return SIZE_DEFAULT;
  return Math.round(Math.min(SIZE_MAX, Math.max(SIZE_MIN, n)));
}

/** Everything both renderers need, from raw props. Unknown values fall back to the defaults. */
export function rigModel(props = {}) {
  const shape = pick(SHAPES, props.shape, "honey");
  const color = pick(COLORS, props.color, "honey");
  const mood = pick(MOODS, props.mood, "idle");
  const eyes = pick(EYE_PRESETS, props.eyes, MOOD_EYES[mood]);
  // shortcut: plush has no @3x bases yet, so it renders flat; switch here when the Track 2 assets land.
  const finish = "flat";
  const size = clampRigSize(props.size ?? SIZE_DEFAULT);
  const label = typeof props.label === "string" ? props.label.trim() : "";
  const interactive = props.interactive === true;
  const accessory =
    mood === "cheer" || props.showBubble === true
      ? (MOOD_ACCESSORY[mood] ?? null)
      : null;
  const body = BODIES[shape];
  const { x, y, s } = body.face;
  const className = [
    "joy-yoji",
    `joy-yoji--${shape}`,
    `joy-yoji--color-${color}`,
    `joy-yoji--mood-${mood}`,
    `joy-yoji--finish-${finish}`,
    interactive ? "joy-yoji--interactive" : "",
  ]
    .filter(Boolean)
    .join(" ");
  return {
    shape,
    color,
    mood,
    eyes,
    finish,
    size,
    label,
    interactive,
    accessory,
    className,
    bodyPath: body.d,
    shinePath: body.shine,
    faceTransform: `translate(${x} ${y}) scale(${r1(s / 100)})`,
    /** Gaze offset in screen px (the motion engine's units) as a transform in the 100-unit view box. */
    gazeTransform: (gx, gy) =>
      `translate(${r1((gx * 100) / size)}px,${r1((gy * 100) / size)}px)`,
    eyePaths: EYES[eyes],
    svgA11y: label
      ? { role: "img", "aria-label": label }
      : { "aria-hidden": "true" },
  };
}
