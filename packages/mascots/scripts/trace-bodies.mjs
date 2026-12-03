#!/usr/bin/env node
// Usage: node scripts/trace-bodies.mjs <masters-512 dir> [shape...]
// F-110: traces the 50%-alpha outline of each yoji-fluffy-<shape>.png master into a smooth closed M/C/Z path in the
// rig's 0..100 view box, plus a shine ellipse inside the upper-left of the body. Prints JSON to paste into BODIES.
import path from "node:path";
import sharp from "sharp";

const GRID = 400;
// [points, smoothing half-window]: legs and arms need more points. Convex shapes are traced from the convex hull of
// the outline, so fur bumps along straight edges cannot make the flat body wobble.
const DEFAULT_TUNING = [40, 6];
const CONVEX = new Set([
  "circle",
  "pebble",
  "triangle",
  "hexagon",
  "square",
  "diamond",
  "pentagon",
]);
const TUNING = {
  octopus: [64, 8],
  star: [64, 8],
  ...JSON.parse(process.env.TRACE_TUNING ?? "{}"),
};
const r2 = (n) => Math.round(n * 100) / 100;

async function maskOf(file) {
  const { data } = await sharp(file)
    .ensureAlpha()
    .extractChannel("alpha")
    .resize(GRID, GRID)
    .raw()
    .toBuffer({ resolveWithObject: true });
  return (x, y) =>
    x >= 0 && y >= 0 && x < GRID && y < GRID && data[y * GRID + x] >= 128;
}

/** Moore-neighbour trace of the outer boundary, starting at the first filled pixel in scan order. */
function traceOutline(inside) {
  let start;
  for (let y = 0; y < GRID && !start; y++)
    for (let x = 0; x < GRID; x++)
      if (inside(x, y)) {
        start = [x, y];
        break;
      }
  const dirs = [
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [-1, -1],
    [0, -1],
    [1, -1],
  ];
  const out = [start];
  let [cx, cy] = start;
  let back = 4;
  for (let guard = 0; guard < GRID * GRID; guard++) {
    let found = false;
    for (let i = 1; i <= 8; i++) {
      const d = (back + i) % 8;
      const nx = cx + dirs[d][0];
      const ny = cy + dirs[d][1];
      if (inside(nx, ny)) {
        back = (d + 4) % 8;
        cx = nx;
        cy = ny;
        found = true;
        break;
      }
    }
    if (!found || (cx === start[0] && cy === start[1])) break;
    out.push([cx, cy]);
  }
  return out;
}

/** Convex hull (monotone chain), counter-clockwise in screen space like the traced outline. */
function hull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const out = [];
    for (const q of list) {
      while (out.length >= 2 && cross(out.at(-2), out.at(-1), q) <= 0)
        out.pop();
      out.push(q);
    }
    return out.slice(0, -1);
  };
  return [...half(p), ...half([...p].reverse())];
}

function smooth(pts, k) {
  const n = pts.length;
  return pts.map((_, i) => {
    let sx = 0;
    let sy = 0;
    for (let j = -k; j <= k; j++) {
      const p = pts[(i + j + n) % n];
      sx += p[0];
      sy += p[1];
    }
    return [sx / (2 * k + 1), sy / (2 * k + 1)];
  });
}

function resample(pts, count) {
  const closed = [...pts, pts[0]];
  const seg = closed
    .slice(1)
    .map((p, i) => Math.hypot(p[0] - closed[i][0], p[1] - closed[i][1]));
  const total = seg.reduce((a, b) => a + b, 0);
  const out = [];
  let i = 0;
  let acc = 0;
  for (let n = 0; n < count; n++) {
    const want = (n * total) / count;
    while (acc + seg[i] < want) acc += seg[i++];
    const t = seg[i] ? (want - acc) / seg[i] : 0;
    out.push([
      closed[i][0] + (closed[i + 1][0] - closed[i][0]) * t,
      closed[i][1] + (closed[i + 1][1] - closed[i][1]) * t,
    ]);
  }
  return out;
}

/** Closed Catmull-Rom spline through the points as cubic Beziers, in view-box units, starting at the top-centre point. */
function toPath(pts) {
  const s = 100 / GRID;
  const top = pts.reduce(
    (best, p, i) =>
      p[1] - Math.abs(p[0] - GRID / 2) * 0.05 <
      pts[best][1] - Math.abs(pts[best][0] - GRID / 2) * 0.05
        ? i
        : best,
    0,
  );
  const p = [...pts.slice(top), ...pts.slice(0, top)].map(([x, y]) => [
    x * s,
    y * s,
  ]);
  const n = p.length;
  const pt = (q) => `${r2(q[0])} ${r2(q[1])}`;
  let d = `M${pt(p[0])}`;
  for (let i = 0; i < n; i++) {
    const p0 = p[(i - 1 + n) % n];
    const p1 = p[i];
    const p2 = p[(i + 1) % n];
    const p3 = p[(i + 2) % n];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${pt(c1)} ${pt(c2)} ${pt(p2)}`;
  }
  return d.replace(/C([^C]*)$/, "C$1Z");
}

/** Shine centre: the upper-left target pulled toward the centroid until the whole ellipse sits inside the body. */
function shine(inside, pts) {
  const s = GRID / 100;
  const xs = pts.map((q) => q[0]);
  const ys = pts.map((q) => q[1]);
  const [x0, x1, y0, y1] = [
    Math.min(...xs),
    Math.max(...xs),
    Math.min(...ys),
    Math.max(...ys),
  ];
  const cx = pts.reduce((a, q) => a + q[0], 0) / pts.length;
  const cy = pts.reduce((a, q) => a + q[1], 0) / pts.length;
  const tx = x0 + 0.3 * (x1 - x0);
  const ty = y0 + 0.24 * (y1 - y0);
  const [rx, ry] = [7, 4];
  for (let t = 1; t >= 0; t -= 0.02) {
    const ex = cx + (tx - cx) * t;
    const ey = cy + (ty - cy) * t;
    const margin = 2.5 * s;
    const ok = Array.from({ length: 16 }, (_, k) => (k * Math.PI) / 8).every(
      (a) =>
        inside(
          Math.round(ex + Math.cos(a) * (rx * s + margin)),
          Math.round(ey + Math.sin(a) * (ry * s + margin)),
        ),
    );
    if (ok) return { cx: r2(ex / s), cy: r2(ey / s), rx, ry };
  }
  return { cx: r2(cx / s), cy: r2(cy / s), rx, ry };
}

const dir = process.argv[2];
if (!dir) {
  console.error(
    "usage: node scripts/trace-bodies.mjs <masters-512 dir> [shape...]",
  );
  process.exit(2);
}
const shapes = process.argv.slice(3);
const out = {};
for (const shape of shapes) {
  const inside = await maskOf(path.join(dir, `yoji-fluffy-${shape}.png`));
  const [points, k] = TUNING[shape] ?? DEFAULT_TUNING;
  const traced = traceOutline(inside);
  const outline = CONVEX.has(shape)
    ? resample(smooth(resample(hull(traced), 400), k), points)
    : resample(smooth(traced, k), points);
  out[shape] = { d: toPath(outline), shine: shine(inside, outline) };
}
console.log(JSON.stringify(out, null, 2));
