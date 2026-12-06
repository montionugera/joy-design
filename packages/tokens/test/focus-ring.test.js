import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

// WCAG 2.2 AA (2.4.7 / 2.4.11): a control that drops the UA outline must show the 2px --joy-focus-ring itself,
// or sit inside a parent that does on :focus-within. Run after `node build.js`.
const css = fs
  .readFileSync(path.resolve("dist/theme.css"), "utf8")
  .replace(/\/\*[\s\S]*?\*\//g, "");
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(
  ([, sel, body]) => ({
    selectors: sel.split(",").map((s) => s.trim().replace(/\s+/g, " ")),
    body,
  }),
);
const RING = /outline:\s*var\(--joy-focus-ring\)/;

const COVERED_BY_PARENT = {
  ".joy-date-picker__input":
    ".joy-date-picker:focus-within:not(:has(.joy-calendar-overlay:focus-within))",
  ".joy-date-picker .joy-date-picker__input:focus-visible":
    ".joy-date-picker:focus-within:not(:has(.joy-calendar-overlay:focus-within))",
  ".joy-date-range-picker__input":
    ".joy-date-range-picker:focus-within:not(:has(.joy-calendar-overlay:focus-within))",
  ".joy-input-number .joy-input-number__input:focus":
    ".joy-input-number:focus-within",
  ".joy-input-number .joy-input-number__input:focus-visible":
    ".joy-input-number:focus-within",
  ".joy-omni-command-bar__input":
    ".joy-omni-command-bar:focus-within .joy-omni-command-bar__field",
  ".joy-command-palette__input": ".joy-command-palette__search:focus-within",
};
const EXEMPT = {
  ".joy-landing-page > main:focus":
    "programmatic skip-link target, not an interactive control",
};

const hasRing = (selector) =>
  rules.some((r) => r.selectors.includes(selector) && RING.test(r.body));

test("the focus-ring token is at least 2px wide in every theme block", () => {
  const widths = [...css.matchAll(/--joy-focus-ring:\s*(\d+)px/g)].map((m) =>
    Number(m[1]),
  );
  assert.ok(widths.length > 0);
  for (const w of widths) assert.ok(w >= 2, `--joy-focus-ring is ${w}px`);
});

test("--joy-focus-ring is an outline value, never used as a box-shadow", () => {
  assert.doesNotMatch(css, /box-shadow:\s*var\(--joy-focus-ring\)/);
});

test("every outline: none rule has a 2px focus ring on the control or its focus-within parent", () => {
  const missing = [];
  for (const { selectors, body } of rules) {
    if (!/outline:\s*(none|0)\s*;/.test(body)) continue;
    for (const sel of selectors) {
      if (/:not\(:focus-visible\)/.test(sel) || EXEMPT[sel]) continue;
      if (COVERED_BY_PARENT[sel]) {
        if (!hasRing(COVERED_BY_PARENT[sel]))
          missing.push(`${sel} (parent ${COVERED_BY_PARENT[sel]})`);
        continue;
      }
      const base = sel.replace(/:(focus|focus-visible)$/, "");
      if (!hasRing(`${base}:focus-visible`) && !hasRing(`${base}:focus`))
        missing.push(sel);
    }
  }
  assert.deepEqual(missing, []);
});

const OUTLINE_SHORTHAND =
  /^(\d+(?:\.\d+)?)px\s+(solid|dashed|dotted|double|groove|ridge|inset|outset)\s+(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\)|var\([^)]*\))$/;
const declarationsIn = (file) =>
  [
    ...fs
      .readFileSync(path.resolve("dist", file), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .matchAll(/--joy-focus-ring:\s*([^;}]+)[;}]/g),
  ].map((m) => m[1].trim());

for (const file of ["tokens.css", "presets.css", "theme.css", "genres.css"]) {
  test(`every --joy-focus-ring in ${file} is a >=2px outline shorthand, never a bare color`, () => {
    const values = declarationsIn(file);
    assert.ok(values.length > 0, `${file} has no --joy-focus-ring`);
    for (const v of values) {
      const m = OUTLINE_SHORTHAND.exec(v);
      assert.ok(
        m,
        `${file}: --joy-focus-ring "${v}" is not '<width>px <style> <color>'`,
      );
      assert.ok(
        Number(m[1]) >= 2,
        `${file}: --joy-focus-ring "${v}" is under 2px`,
      );
    }
  });
}

test("genres.css emits at least 21 valid --joy-focus-ring declarations", () => {
  assert.ok(declarationsIn("genres.css").length >= 21);
});
