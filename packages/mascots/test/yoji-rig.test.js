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
} from "../src/yoji-rig.js";

import { yojiRigHtml } from "../scripts/yoji-rig-html.mjs";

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
  const src = html.replace(/<!--[\s\S]*?-->/g, "");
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
      if (k === "id") v = idOf(v.replace(/-body$/, "")) + "-body";
      v = v.replace(/url\(#(.+)-body\)/, (_, raw) => `url(#${idOf(raw)}-body)`);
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
                `class="joy-yoji joy-yoji--${shape} joy-yoji--color-${color} joy-yoji--mood-${mood} joy-yoji--finish-flat"`,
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
  assert.strictEqual(count, 5 * 5 * 12 * 6);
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

test("mood picks default eyes; eyes overrides; plush falls back to flat; size clamps to 24-256", () => {
  for (const mood of MOODS)
    assert.strictEqual(rigModel({ mood }).eyes, MOOD_EYES[mood]);
  assert.strictEqual(rigModel({ mood: "cheer", eyes: "wink" }).eyes, "wink");
  assert.strictEqual(rigModel({ finish: "plush" }).finish, "flat");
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
