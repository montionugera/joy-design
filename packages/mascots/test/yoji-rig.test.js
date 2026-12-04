import "./helpers.js";
import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import { render } from "svelte/server";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  SHAPES,
  COLORS,
  EYE_PRESETS,
  MOODS,
  MOOD_EYES,
  EYES,
  BODIES,
  rigModel,
  clampRigSize,
  SETS,
  PALETTES,
  VELVET_SHAPES,
  TINT_STOPS,
  tintTable,
  hexColor,
  stopsFromHex,
  setYojiDefaults,
  getYojiDefaults,
  relativeLuminance,
  EYE_CONTRAST_LUMINANCE_THRESHOLD,
} from "../src/yoji-rig.js";
import { renderYojiRig as yojiRigHtml, PLUSH_URLS } from "../src/rig.js";

const { default: SvelteRig } = await import("../src/YojiRig.svelte");
const { YojiRig: ReactRig } = await import("../src/react/YojiRig.tsx");

const svelteHtml = (props) => render(SvelteRig, { props }).body;
const reactHtml = (props) => renderToStaticMarkup(h(ReactRig, props));

/** Token stream of the markup: tags with sorted attributes, text, closes. Per-instance ids become #id1, #id2... */
function normalise(html) {
  const ids = new Map();
  const idOf = (raw) => {
    if (!ids.has(raw)) ids.set(raw, `id${ids.size + 1}`);
    return ids.get(raw);
  };
  const out = [];
  // Svelte takes the bundler URL (static import), React and /rig take new URL(): compare the picture file only.
  const src = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/href="[^"]*\/(yoji-[\w@-]+\.webp)"/g, 'href="$1"');
  for (const m of src.matchAll(/<(\/?)([\w-]+)([^>]*?)(\/?)>|([^<]+)/g)) {
    if (m[5] !== undefined) {
      const t = m[5].trim();
      if (t) out.push(`text:${t}`);
      continue;
    }
    if (m[1]) {
      out.push(`</${m[2]}>`);
      continue;
    }
    const attrs = [];
    for (const a of m[3].matchAll(/([\w:-]+)="([^"]*)"/g)) {
      let [, k, v] = a;
      if (k === "id")
        v = v.replace(
          /^(.+)-(body|tint)$/,
          (_, raw, kind) => `${idOf(raw)}-${kind}`,
        );
      v = v.replace(
        /url\(#(.+)-(body|tint)\)/,
        (_, raw, kind) => `url(#${idOf(raw)}-${kind})`,
      );
      if (k === "style")
        v = v.replace(/\s+/g, "").split(";").filter(Boolean).sort().join(";");
      attrs.push(`${k}=${v}`);
    }
    out.push(`<${m[2]} ${attrs.sort().join(" ")}>`);
    if (m[4]) out.push(`</${m[2]}>`);
  }
  return out;
}

const svg = (html) => html.match(/<svg\b[^>]*>/)[0];
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];

test("every shape x color x eye preset x mood renders in Svelte and React, with no color literal in the markup", () => {
  let count = 0;
  for (const shape of SHAPES)
    for (const color of COLORS)
      for (const eyes of EYE_PRESETS)
        for (const mood of MOODS) {
          const props = { shape, color, eyes, mood };
          for (const html of [svelteHtml(props), reactHtml(props)]) {
            assert.match(
              html,
              new RegExp(
                `class="joy-yoji joy-yoji--${shape} joy-yoji--color-${color} joy-yoji--mood-${mood} joy-yoji--finish-flat joy-yoji--eyes-${rigModel({ color }).eyeTone}"`,
              ),
            );
            assert.match(html, new RegExp(`data-eyes="${eyes}"`));
            const eyeCount = (
              html.match(/class="joy-yoji__eye joy-yoji__eye--/g) ?? []
            ).length;
            assert.strictEqual(
              eyeCount,
              2,
              `${shape}/${color}/${eyes}/${mood}: two eyes`,
            );
            assert.ok(
              html.includes(`d="${BODIES[shape].d}"`),
              "the shape body path",
            );
            assert.doesNotMatch(
              html,
              /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/,
              "no color literal",
            );
          }
          count++;
        }
  assert.strictEqual(count, 16 * 5 * 12 * 6);
});

test("Svelte and React YojiRig (and the hub's static renderer) produce identical markup, classes and aria for the same props", () => {
  const cases = [
    {},
    { label: "Yoji" },
    { label: "   " },
    { mood: "thinking", showBubble: true, label: "Yoji is thinking" },
    { mood: "sleepy", showBubble: true },
    { mood: "cheer", showBubble: true },
    { mood: "idle", showBubble: true },
    { interactive: true, size: 999 },
    { finish: "plush", size: 3 },
    { shape: "nope", color: "pink", mood: "angry", eyes: "x" },
    { finish: "plush", shape: "octopus", mood: "cheer", label: "Yoji" },
    {
      finish: "plush",
      set: "velvet",
      shape: "cloud",
      palette: "vivid",
      color: "lime",
      size: 200,
    },
    {
      finish: "plush",
      set: "velvet",
      shape: "star",
      palette: "cozy",
      color: "violet",
    },
    { finish: "plush", color: "#E879A8", mood: "thinking", showBubble: true },
    { color: "#abc", shape: "ghost" },
    { mood: "thinking", showBubble: true, label: "Yoji", decorative: true },
    { finish: "matte", set: "wool", palette: "neon", color: "#12" },
  ];
  for (const shape of SHAPES)
    for (const eyes of EYE_PRESETS)
      cases.push({ shape, eyes, color: COLORS[EYE_PRESETS.indexOf(eyes) % 5] });
  for (const props of cases) {
    assert.deepStrictEqual(
      normalise(svelteHtml(props)),
      normalise(reactHtml(props)),
      JSON.stringify(props),
    );
    assert.deepStrictEqual(
      normalise(yojiRigHtml(props, "hub")),
      normalise(svelteHtml(props)),
      `hub renderer: ${JSON.stringify(props)}`,
    );
  }
});

test('label: empty means decorative aria-hidden, a label means role="img" + aria-label', () => {
  for (const html of [
    svelteHtml({}),
    reactHtml({}),
    svelteHtml({ label: "" }),
    reactHtml({ label: "" }),
  ]) {
    const tag = svg(html);
    assert.strictEqual(attr(tag, "aria-hidden"), "true");
    assert.strictEqual(attr(tag, "role"), undefined);
    assert.strictEqual(attr(tag, "aria-label"), undefined);
  }
  for (const html of [
    svelteHtml({ label: "Yoji" }),
    reactHtml({ label: "Yoji" }),
  ]) {
    const tag = svg(html);
    assert.strictEqual(attr(tag, "role"), "img");
    assert.strictEqual(attr(tag, "aria-label"), "Yoji");
    assert.strictEqual(attr(tag, "aria-hidden"), undefined);
  }
});

test('thinking + showBubble renders the ThinkingDots bubble with role="status"; other accessories stay inside the svg', () => {
  for (const html of [
    svelteHtml({ mood: "thinking", showBubble: true }),
    reactHtml({ mood: "thinking", showBubble: true }),
  ]) {
    const bubble = html.match(/<span class="joy-yoji__bubble[^"]*"[^>]*>/)[0];
    assert.strictEqual(attr(bubble, "role"), "status");
    assert.strictEqual(attr(bubble, "aria-live"), "polite");
    assert.match(bubble, /joy-thinking-dots joy-thinking-dots--sm/);
    assert.strictEqual(
      (html.match(/joy-thinking-dots__dot" aria-hidden="true"/g) ?? []).length,
      3,
    );
    assert.match(html, /joy-thinking-dots__label">Thinking\.\.\.</);
  }
  for (const html of [
    svelteHtml({ mood: "thinking" }),
    reactHtml({ mood: "thinking" }),
  ])
    assert.doesNotMatch(
      html,
      /joy-yoji__bubble/,
      "no bubble without showBubble",
    );
  assert.match(
    svelteHtml({ mood: "sleepy", showBubble: true }),
    /joy-yoji__accessory joy-yoji__zz/,
  );
  assert.match(
    reactHtml({ mood: "cheer", showBubble: true }),
    /joy-yoji__accessory joy-yoji__sparkles/,
  );
  assert.doesNotMatch(
    reactHtml({ mood: "focused", showBubble: true }),
    /joy-yoji__accessory|joy-yoji__bubble/,
    "focused has no accessory",
  );
});

test("defaults: honey shape, honey color, idle mood with neutral eyes, flat, 64px", () => {
  const m = rigModel();
  assert.deepStrictEqual(
    [m.shape, m.color, m.mood, m.eyes, m.finish, m.size],
    ["honey", "honey", "idle", "neutral", "flat", 64],
  );
  const html = svelteHtml({});
  assert.match(html, /style="width:\s?64px;\s?height:\s?64px;?"/);
  assert.match(svg(html), /width="64" height="64"/);
});

test("mood picks default eyes; eyes overrides; finish is honored with flat default; size clamps to 24-256", () => {
  for (const mood of MOODS)
    assert.strictEqual(rigModel({ mood }).eyes, MOOD_EYES[mood]);
  assert.strictEqual(rigModel({ mood: "cheer", eyes: "wink" }).eyes, "wink");
  assert.strictEqual(rigModel({ finish: "plush" }).finish, "plush");
  assert.strictEqual(rigModel({ finish: "matte" }).finish, "flat");
  assert.strictEqual(rigModel().plush, null, "flat has no plush picture");
  assert.strictEqual(clampRigSize(3), 24);
  assert.strictEqual(clampRigSize(999), 256);
  assert.strictEqual(clampRigSize("abc"), 64);
  assert.strictEqual(clampRigSize(100.4), 100);
});

test("12 distinct eye presets, two eyes each, paths built from M/L/C/Z only (the Swift parser reads the same set)", () => {
  assert.strictEqual(EYE_PRESETS.length, 12);
  const seen = new Set();
  for (const preset of EYE_PRESETS) {
    const pair = EYES[preset];
    assert.strictEqual(pair.length, 2, preset);
    const key = pair.map((e) => e.kind + e.d).join("|");
    assert.ok(!seen.has(key), `${preset} differs from the others`);
    seen.add(key);
    for (const e of pair)
      assert.match(e.d, /^M[-\d. MLCZ]+$/, `${preset}: ${e.d}`);
  }
  for (const shape of SHAPES) {
    assert.match(BODIES[shape].d, /^M[-\d. MLCZ]+$/);
    assert.match(BODIES[shape].shine, /^M[-\d. MLCZ]+$/);
  }
});

test("the YojiRig components and their CSS carry no color literal (lint-colors rule)", () => {
  for (const f of [
    "../src/YojiRig.svelte",
    "../src/react/YojiRig.tsx",
    "../src/rig.js",
    "../src/yoji-rig.js",
    "../src/yoji-motion.js",
    "../src/mascot.css",
  ]) {
    const src = fs.readFileSync(new URL(f, import.meta.url), "utf8");
    assert.doesNotMatch(
      src,
      /#[0-9a-fA-F]{3,8}\b|(?:rgba?|hsla?)\(|var\(--joy-[^,)]*,/,
      f,
    );
  }
});

test("F-113: bubble thinking dots use --joy-text-secondary, no --joy-text-muted in bubble rules", () => {
  const css = fs.readFileSync(new URL("../src/mascot.css", import.meta.url), "utf8");
  const bubbleRules = [...css.matchAll(/[^{}]*\.joy-yoji__bubble[^{}]*\{[^}]*\}/g)].map((m) => m[0]);
  assert.ok(bubbleRules.length > 0);
  const dotsRule = bubbleRules.find((r) => /\.joy-yoji__bubble\.joy-thinking-dots\s*\{/.test(r));
  assert.match(dotsRule, /color:\s*var\(--joy-text-secondary\)/);
  for (const r of bubbleRules) assert.doesNotMatch(r, /--joy-text-muted/, r);
});

test("review fixes: cheer sparkles need no showBubble; gaze px converts to view-box units by size", () => {
  for (const html of [
    svelteHtml({ mood: "cheer" }),
    reactHtml({ mood: "cheer" }),
  ]) {
    assert.match(html, /joy-yoji__accessory joy-yoji__sparkles/);
  }
  assert.strictEqual(
    rigModel({ size: 64 }).gazeTransform(3.5, -3.5),
    "translate(5.47px,-5.47px)",
  );
  assert.strictEqual(
    rigModel({ size: 256 }).gazeTransform(3.5, -3.5),
    "translate(1.37px,-1.37px)",
  );
  assert.strictEqual(
    rigModel({ size: 100 }).gazeTransform(0, 0),
    "translate(0px,0px)",
  );
});

test("16 shapes: every body is inside the view box and holds every eye preset's extent", () => {
  assert.strictEqual(SHAPES.length, 16);
  for (const shape of SHAPES) {
    const nums = BODIES[shape].d.match(/-?[\d.]+/g).map(Number);
    const xs = nums.filter((_, i) => i % 2 === 0);
    const ys = nums.filter((_, i) => i % 2 === 1);
    const [x0, x1, y0, y1] = [
      Math.min(...xs),
      Math.max(...xs),
      Math.min(...ys),
      Math.max(...ys),
    ];
    assert.ok(x0 >= 0 && y0 >= 0 && x1 <= 100 && y1 <= 100, shape);
    // Eyes span 15..85 x 29..72 of the face box across all 12 presets (shadow included).
    const { x, y, s } = BODIES[shape].face;
    const eyes = [x + 0.15 * s, x + 0.85 * s, y + 0.29 * s, y + 0.72 * s];
    assert.ok(
      eyes[0] >= x0 && eyes[1] <= x1 && eyes[2] >= y0 && eyes[3] <= y1,
      `${shape} eyes inside the body`,
    );
  }
});

test("plush: picture key follows set, shape and size; velvet covers its 5 shapes and borrows fluffy for the rest", () => {
  assert.deepStrictEqual(VELVET_SHAPES, [
    "honey",
    "capsule",
    "cloud",
    "drop",
    "squircle",
  ]);
  assert.strictEqual(
    rigModel({ finish: "plush" }).plush.key,
    "yoji-fluffy-honey",
  );
  assert.strictEqual(
    rigModel({ finish: "plush", set: "velvet", shape: "cloud" }).plush.key,
    "yoji-velvet-cloud",
  );
  assert.strictEqual(
    rigModel({ finish: "plush", set: "velvet", shape: "star" }).plush.key,
    "yoji-fluffy-star",
  );
  assert.strictEqual(
    rigModel({ finish: "plush", size: 128 }).plush.key,
    "yoji-fluffy-honey",
  );
  assert.strictEqual(
    rigModel({ finish: "plush", size: 129 }).plush.key,
    "yoji-fluffy-honey@2x",
  );
  for (const shape of SHAPES)
    for (const set of SETS)
      for (const size of [64, 256]) {
        const { key } = rigModel({ finish: "plush", set, shape, size }).plush;
        assert.ok(PLUSH_URLS[key], `${key} has a URL`);
        assert.ok(
          fs.existsSync(new URL(PLUSH_URLS[key])),
          `${key} file exists`,
        );
      }
  assert.strictEqual(Object.keys(PLUSH_URLS).length, 42);
});

test("plush markup: one tinted picture through a per-instance sRGB filter; flat markup references no picture", () => {
  for (const html of [
    svelteHtml({ finish: "plush", shape: "jelly" }),
    reactHtml({ finish: "plush", shape: "jelly" }),
  ]) {
    assert.strictEqual((html.match(/<image /g) ?? []).length, 1);
    assert.match(html, /color-interpolation-filters="sRGB"/);
    assert.match(
      html,
      /<feColorMatrix [^>]*values="0\.36 0\.54 0\.10 0 0 0\.36 0\.54 0\.10 0 0 0\.36 0\.54 0\.10 0 0 0 0 0 1 0"/,
    );
    assert.strictEqual(
      (html.match(/type="table" tableValues="(?:[\d.]+ ){32}[\d.]+"/g) ?? [])
        .length,
      3,
    );
    assert.match(html, /yoji-fluffy-jelly\.webp/);
    assert.doesNotMatch(html, /joy-yoji__body|joy-yoji__rim|joy-yoji__shine/);
    assert.match(
      html,
      /joy-yoji--finish-plush joy-yoji--eyes-ink joy-yoji--set-fluffy joy-yoji--palette-soft/,
    );
  }
  for (const shape of SHAPES) {
    const html = svelteHtml({ shape });
    assert.doesNotMatch(
      html,
      /<image|\.webp|data-set|data-palette/,
      `${shape} flat`,
    );
  }
});

test("tint table: 33 entries per channel, pinned to the playground formula at luminance 0, 0.5 and 1", () => {
  const t = tintTable(TINT_STOPS.soft.honey);
  const r = t.r.split(" "),
    g = t.g.split(" "),
    b = t.b.split(" ");
  assert.strictEqual(r.length, 33);
  assert.deepStrictEqual([r[0], g[0], b[0]], ["0.250", "0.155", "0.009"]);
  assert.deepStrictEqual([r[16], g[16], b[16]], ["0.806", "0.563", "0.080"]);
  assert.deepStrictEqual([r[32], g[32], b[32]], ["1.000", "0.968", "0.849"]);
  for (const palette of PALETTES)
    for (const color of COLORS) {
      const tt = rigModel({ finish: "plush", palette, color }).plush.table;
      assert.deepStrictEqual(
        tt,
        tintTable(TINT_STOPS[palette][color]),
        `${palette}/${color}`,
      );
    }
});

test("hex colors: normalised, ramp of tints and shades, custom class; flat gets the three gradient variables", () => {
  assert.strictEqual(hexColor("#ABC"), "#aabbcc");
  assert.strictEqual(hexColor("e879a8"), "#e879a8");
  for (const bad of ["#12", "pink", "#ggg000", 42, null])
    assert.strictEqual(hexColor(bad), null);
  assert.deepStrictEqual(stopsFromHex("#808080"), [
    [214, 214, 214],
    [166, 166, 166],
    [128, 128, 128],
    [92, 92, 92],
    [56, 56, 56],
  ]);
  const flat = rigModel({ color: "#808080" });
  assert.strictEqual(flat.color, "#808080");
  assert.match(flat.className, /joy-yoji--color-custom/);
  assert.strictEqual(
    flat.style,
    "width:64px;height:64px;--joy-yoji-hi:#a6a6a6;--joy-yoji-mid:#808080;--joy-yoji-lo:#5c5c5c",
  );
  const plush = rigModel({
    finish: "plush",
    color: "#808080",
    palette: "vivid",
  });
  assert.deepStrictEqual(
    plush.plush.table,
    tintTable(stopsFromHex("#808080")),
    "hex ignores the palette",
  );
  assert.strictEqual(plush.style, "width:64px;height:64px");
});

test("setYojiDefaults switches set and palette app-wide for rigs that omit them; props still win", () => {
  try {
    assert.deepStrictEqual(
      setYojiDefaults({ set: "velvet", palette: "cozy" }),
      { set: "velvet", palette: "cozy" },
    );
    const m = rigModel({ finish: "plush", shape: "drop" });
    assert.strictEqual(m.plush.key, "yoji-velvet-drop");
    assert.strictEqual(m.palette, "cozy");
    assert.deepStrictEqual(m.plush.table, tintTable(TINT_STOPS.cozy.honey));
    assert.strictEqual(
      rigModel({ finish: "plush", palette: "vivid" }).palette,
      "vivid",
    );
    setYojiDefaults({ set: "nope", palette: "neon" });
    assert.deepStrictEqual(
      getYojiDefaults(),
      { set: "velvet", palette: "cozy" },
      "unknown values are ignored",
    );
  } finally {
    setYojiDefaults({ set: "fluffy", palette: "soft" });
  }
});

test("decorative: aria-hidden even with a label, and the thinking bubble is not a live region", () => {
  for (const html of [
    svelteHtml({
      label: "Yoji",
      decorative: true,
      mood: "thinking",
      showBubble: true,
    }),
    reactHtml({
      label: "Yoji",
      decorative: true,
      mood: "thinking",
      showBubble: true,
    }),
  ]) {
    assert.strictEqual(attr(svg(html), "aria-hidden"), "true");
    assert.doesNotMatch(html, /aria-label|role="status"|aria-live/);
    assert.match(
      html,
      /<span class="joy-yoji__bubble[^"]*" aria-hidden="true"/,
    );
  }
});

test("renderYojiRig rejects an id that is not a plain identifier (it lands unescaped in id= and url(#...))", () => {
  assert.throws(
    () => yojiRigHtml({}, '"><img src=x onerror=alert(1)>'),
    /plain identifier/,
  );
  assert.throws(() => yojiRigHtml({}, ""), /plain identifier/);
  assert.throws(() => yojiRigHtml({}, undefined), /plain identifier/);
  assert.throws(() => yojiRigHtml({}, null), /plain identifier/);
  assert.throws(() => yojiRigHtml({}, 7), /plain identifier/);
  assert.match(yojiRigHtml({}, "hub-yoji-1"), /id="hub-yoji-1-body"/);
});

test("YojiRig.svelte takes plush URLs from static imports (PLUSH_ASSETS), so Vite SSR never emits file:///", async () => {
  const { PLUSH_ASSETS } = await import("../src/plush-assets.js");
  assert.deepStrictEqual(
    Object.keys(PLUSH_ASSETS).sort(),
    Object.keys(PLUSH_URLS).sort(),
  );
  for (const [key, url] of Object.entries(PLUSH_ASSETS))
    assert.strictEqual(
      url,
      `/assets/${key}.webp`,
      `${key} imports its own file`,
    );
  const svelteSrc = fs.readFileSync(
    new URL("../src/YojiRig.svelte", import.meta.url),
    "utf8",
  );
  assert.match(svelteSrc, /from '\.\/plush-assets\.js'/);
  assert.doesNotMatch(svelteSrc, /plush-urls/);
  const html = svelteHtml({ finish: "plush", shape: "octopus" });
  assert.match(html, /href="\/assets\/yoji-fluffy-octopus\.webp"/);
  assert.doesNotMatch(html, /file:/);
});

const tokenColors = JSON.parse(
  fs.readFileSync(
    new URL("../../tokens/src/tokens.json", import.meta.url),
    "utf8",
  ),
).color;
const tokenRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const EYE_RGB = {
  ink: tokenRgb(tokenColors.ink["500"].value),
  cream: tokenRgb(tokenColors.cream["50"].value),
};
const contrast = (a, b) => {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort(
    (x, y) => y - x,
  );
  return (hi + 0.05) / (lo + 0.05);
};

test("F-112 bonus: tokens.json *-500 equals TINT_STOPS.vivid[color][2] for every named color (flat body = vivid stop)", () => {
  for (const c of COLORS)
    assert.deepStrictEqual(
      tokenRgb(tokenColors[c]["500"].value),
      TINT_STOPS.vivid[c][2],
      c,
    );
});

test("F-112 eyeTone: >= 4:1 against the face mid stop for flat, plush and boundary custom colors", () => {
  assert.strictEqual(EYE_CONTRAST_LUMINANCE_THRESHOLD, 0.1993);
  const check = (props, faceMid, label) => {
    const { eyeTone } = rigModel(props);
    const ratio = contrast(EYE_RGB[eyeTone], faceMid);
    assert.ok(ratio >= 4, `${label}: ${eyeTone} ${ratio.toFixed(2)}:1`);
    return eyeTone;
  };
  const cream = new Set(["cobalt", "violet"]);
  for (const palette of [undefined, "cozy"]) {
    try {
      if (palette) setYojiDefaults({ palette });
      for (const c of COLORS) {
        const tone = check(
          { color: c },
          TINT_STOPS.vivid[c][2],
          `flat/${c} defaults=${palette ?? "soft"}`,
        );
        assert.strictEqual(tone, cream.has(c) ? "cream" : "ink", `flat/${c}`);
        assert.strictEqual(
          rigModel({ color: c, palette: "soft" }).eyeTone,
          tone,
          "flat ignores palette",
        );
      }
    } finally {
      setYojiDefaults({ set: "fluffy", palette: "soft" });
    }
  }
  for (const p of PALETTES)
    for (const c of COLORS) {
      const tone = check(
        { color: c, finish: "plush", palette: p },
        TINT_STOPS[p][c][2],
        `${p}/${c}`,
      );
      assert.strictEqual(
        tone,
        p === "vivid" && cream.has(c) ? "cream" : "ink",
        `${p}/${c}`,
      );
    }
  for (const hex of ["#ffffff", "#ffea00", "#777777", "#334155", "#000000"])
    for (const finish of ["flat", "plush"])
      check({ color: hex, finish }, stopsFromHex(hex)[2], `${hex} ${finish}`);
});

test("F-112 eyeTone markup: Svelte, React and /rig carry the same data-eye-tone and joy-yoji--eyes-* class", () => {
  for (const [props, tone] of [
    [{ color: "honey" }, "ink"],
    [{ color: "cobalt" }, "cream"],
    [{ color: "cobalt", finish: "plush", palette: "cozy" }, "ink"],
    [{ color: "#334155" }, "cream"],
  ]) {
    for (const html of [
      svelteHtml(props),
      reactHtml(props),
      yojiRigHtml(props, "rig1"),
    ]) {
      const root = html.match(/<span\b[^>]*>/)[0];
      assert.strictEqual(
        attr(root, "data-eye-tone"),
        tone,
        JSON.stringify(props),
      );
      assert.match(
        attr(root, "class"),
        new RegExp(`\\bjoy-yoji--eyes-${tone}\\b`),
      );
    }
  }
});
