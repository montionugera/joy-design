// F-107 Wave 1A polish: overlay inputs on border-strong, Honey 12px buttons, 48px touch CTA floor,
// SegmentedControl sunken track + sliding thumb, and the CSS splitter keeping scoped rules with their block.
import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { contrastRatio } from "../scripts/color.mjs";
import { parseCssTokens } from "./helpers/css-tokens.js";
import { splitComponentCss, topLevelSelectors } from "../scripts/split-css.mjs";
import { genrePresets } from "../scripts/genres.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const read = (f) =>
  fs.readFileSync(path.resolve(__dirname, "../dist", f), "utf8");
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const theme = strip(read("theme.css"));
const genres = strip(read("genres.css"));

/** Body of the first rule whose selector list contains `selector` as one top-level selector. */
function ruleWith(css, selector, from = 0) {
  const re = /([^{}]+)\{([^{}]*)\}/g;
  re.lastIndex = from;
  let m;
  while ((m = re.exec(css))) {
    const sels = topLevelSelectors(m[1]).map((s) =>
      s.trim().replace(/\s+/g, " "),
    );
    if (sels.includes(selector)) return { body: m[2], index: m.index };
  }
  assert.fail(`missing rule for ${selector}`);
}

/** The contents of every `@media <query> { ... }` block, joined. */
function mediaBodies(css, query) {
  const out = [];
  let i = 0;
  while ((i = css.indexOf(`@media ${query} {`, i)) !== -1) {
    let depth = 0;
    let j = css.indexOf("{", i);
    const start = j + 1;
    for (; j < css.length; j++) {
      if (css[j] === "{") depth++;
      else if (css[j] === "}" && --depth === 0) break;
    }
    out.push(css.slice(start, j));
    i = j;
  }
  return out.join("\n");
}

const OVERLAY_SCOPE =
  ".joy-overlay *, .joy-modal *, .joy-drawer *, .joy-popconfirm__panel *, .joy-command-palette *, .joy-omni-command-bar__tray *, .joy-sound-controller__popover *";
const OVERLAY_CONTROLS = [
  ".joy-input",
  ".joy-textarea",
  ".joy-select",
  "select.joy-select",
  ".joy-input-number__input",
  ".joy-date-picker__input",
  ".joy-select__search",
  ".joy-date-picker",
  ".joy-input-number",
  ".joy-treeselect__control",
  ".joy-cascader__control",
  ".joy-treeselect__search",
  ".joy-date-range-picker",
  ".joy-dropdown__search",
];

test("F-107 overlay inputs: the border controls use inside overlays keeps >= 3:1 on --joy-surface-overlay, light and dark", () => {
  const { light, dark, mediaDarkVars } = parseCssTokens(read("theme.css"));
  // border-default itself is unchanged: the fix is scoped to overlays, not global.
  assert.strictEqual(light["--joy-border-default"].toLowerCase(), "#88867f");
  assert.strictEqual(dark["--joy-border-default"].toLowerCase(), "#566a87");
  assert.strictEqual(
    mediaDarkVars["--joy-border-default"].toLowerCase(),
    "#566a87",
  );
  // The reason for the fix: dark border-default on the navy.500 overlay is under the 3:1 non-text floor.
  assert.ok(
    contrastRatio(dark["--joy-border-default"], dark["--joy-surface-overlay"]) <
      3,
  );

  const failures = [];
  for (const control of OVERLAY_CONTROLS) {
    const { body } = ruleWith(theme, `${control}:where(${OVERLAY_SCOPE})`);
    const used = body.match(/border-color:\s*var\((--joy-[\w-]+)\)/)?.[1];
    assert.strictEqual(
      used,
      "--joy-border-strong",
      `${control} inside overlays uses border-strong`,
    );
    for (const [name, t] of [
      ["Light", light],
      ["Dark", dark],
      ["Dark (media)", { ...light, ...mediaDarkVars }],
    ]) {
      const ratio = contrastRatio(t[used], t["--joy-surface-overlay"]);
      if (ratio < 3)
        failures.push(
          `${name}: ${control} ${used} ${t[used]} on overlay ${t["--joy-surface-overlay"]} = ${ratio.toFixed(2)}:1`,
        );
    }
  }
  assert.deepStrictEqual(failures, []);

  // Checkbox and radio boxes already sit on border-strong everywhere.
  for (const box of [".joy-checkbox__box", ".joy-radio__circle"]) {
    assert.match(
      ruleWith(theme, box).body,
      /border: 1\.5px solid var\(--joy-border-strong\)/,
      box,
    );
  }
});

test("F-107 overlay inputs: :where() keeps base specificity and comes after the base rule, so focus/error/disabled still win", () => {
  for (const control of OVERLAY_CONTROLS) {
    const overlay = ruleWith(theme, `${control}:where(${OVERLAY_SCOPE})`);
    const base = ruleWith(theme, control);
    assert.ok(
      base.index < overlay.index,
      `${control}: overlay override follows its base rule`,
    );
  }
  // Same check inside the split component file a consumer loads instead of theme.css.
  const input = strip(read("components/input.css"));
  assert.ok(
    ruleWith(input, ".joy-input").index <
      ruleWith(input, `.joy-input:where(${OVERLAY_SCOPE})`).index,
  );
  assert.ok(
    ruleWith(input, `.joy-input:where(${OVERLAY_SCOPE})`).index <
      ruleWith(input, ".joy-input:focus").index,
    "focus rule comes after the overlay override",
  );
  assert.match(
    ruleWith(input, "select.joy-select:hover:not(:disabled)").body,
    /border-strong/,
  );
});

test("F-107 Honey: buttons use the 12px tactile radius; tags, inputs and badges keep the pill", () => {
  const tactile = theme
    .match(/--joy-radius-control-tactile:\s*([^;]+);/)?.[1]
    .trim();
  assert.strictEqual(tactile, "12px");
  const honeyButton = ruleWith(genres, '[data-palette="honey"] .joy-button');
  assert.match(
    honeyButton.body,
    /border-radius: var\(--joy-radius-control-tactile\)/,
  );
  // It must follow the genre-wide `:is(<genres>) :is(.joy-button, ...)` radius rule (same specificity, so order decides).
  const genreWide = genres.indexOf(
    ":is(.joy-button, .joy-input, .joy-select) {",
  );
  assert.ok(
    genreWide !== -1 && genreWide < honeyButton.index,
    "honey radius comes after the genre-wide radius rule",
  );
  // .joy-button covers solid, outline and ghost; no later honey rule puts a different radius back on a variant.
  const later = genres.slice(genres.indexOf("}", honeyButton.index));
  assert.doesNotMatch(
    later,
    /\[data-palette="honey"\][^{]*\.joy-button[^{]*\{[^}]*border-radius/,
  );

  // Pill stays on compact items: Honey's radius-control axis (tags, inputs, chips) and badges' radius-pill.
  assert.strictEqual(genrePresets.honey.axes["radius-control"], "9999px");
  assert.match(
    ruleWith(theme, ".joy-tag").body,
    /border-radius: var\(--joy-radius-control\)/,
  );
  assert.match(
    ruleWith(theme, ".joy-badge").body,
    /border-radius: var\(--joy-radius-pill\)/,
  );
  assert.strictEqual(
    theme.match(/--joy-radius-pill:\s*([^;]+);/)?.[1].trim(),
    "9999px",
  );
});

test("F-107 touch floor: under (pointer: coarse) primary CTAs are >= 48px and every control >= 44px", () => {
  const coarse = mediaBodies(theme, "(pointer: coarse)");
  const cta = ruleWith(
    coarse,
    ":is(.joy-button--solid, .joy-button--danger):not(.joy-button--icon-only, .joy-button--sm)",
  );
  assert.match(cta.body, /min-height: 48px/);
  assert.strictEqual(
    ruleWith(
      coarse,
      ":is(.joy-modal__footer, .joy-drawer__footer, .joy-popconfirm__buttons) .joy-button:not(.joy-button--icon-only)",
    ).body,
    cta.body,
    "sticky overlay footer actions share the 48px floor",
  );
  const heights = Object.fromEntries(
    [
      ...ruleWith(coarse, ":root").body.matchAll(
        /--joy-control-height-(sm|md|lg):\s*(\d+)px/g,
      ),
    ].map((m) => [m[1], Number(m[2])]),
  );
  assert.ok(
    heights.sm >= 44 && heights.md >= 44,
    "sm/md controls (and icon-only widths) are >= 44px",
  );
  assert.ok(heights.lg >= 48, "lg controls are >= 48px");
  assert.match(
    ruleWith(coarse, ".joy-segmented__item").body,
    /min-height: 44px/,
  );
});

test("F-107 SegmentedControl: sunken track, raised sliding thumb on the overlay motion tokens, no slide under reduced motion", () => {
  const track = ruleWith(theme, ".joy-segmented").body;
  assert.match(track, /background: var\(--joy-surface-sunken\)/);
  assert.match(track, /box-shadow: inset /, "inset edge");
  assert.match(track, /position: relative/);

  const thumb = ruleWith(theme, ".joy-segmented__thumb").body;
  assert.match(thumb, /background: var\(--joy-surface-raised\)/);
  assert.match(
    thumb,
    /box-shadow: var\(--joy-elevation-1\), inset 0 1px 0 var\(--joy-border-bevel\)/,
  );
  assert.match(
    thumb,
    /width: calc\(\(100% - 2 \* var\(--joy-space-0-5\)\) \/ var\(--joy-segmented-count\)\)/,
  );
  assert.match(
    thumb,
    /transform: translateX\(calc\(100% \* var\(--joy-segmented-index\)\)\)/,
  );
  assert.match(
    thumb,
    /transition: transform var\(--joy-duration-overlay\) var\(--joy-ease-overlay\)/,
  );
  assert.match(thumb, /pointer-events: none/);
  // RTL: the thumb starts at the inline start and slides the other way.
  assert.match(thumb, /inset-inline-start: var\(--joy-space-0-5\)/);
  assert.doesNotMatch(thumb, /\bleft:/);
  assert.match(
    ruleWith(theme, ".joy-segmented__thumb:dir(rtl)").body,
    /transform: translateX\(calc\(-100% \* var\(--joy-segmented-index\)\)\)/,
  );
  // minmax(0, 1fr) keeps columns equal when labels outgrow a narrow track, so the thumb width stays true.
  assert.match(track, /grid-auto-columns: minmax\(0, 1fr\)/);
  assert.match(
    ruleWith(theme, ".joy-segmented__item").body,
    /z-index: 1/,
    "labels paint above the thumb",
  );
  assert.match(
    ruleWith(theme, ".joy-segmented__thumb ~ .joy-segmented__item--active")
      .body,
    /background: transparent/,
    "with a thumb, the active option drops its own fill",
  );
  assert.match(
    ruleWith(
      mediaBodies(theme, "(prefers-reduced-motion: reduce)"),
      ".joy-segmented__thumb",
    ).body,
    /transition: none/,
  );
});

test("F-107 splitter: commas inside :is()/:where() stay in one selector; a leading scope group is not the block", () => {
  assert.deepStrictEqual(topLevelSelectors(".a:where(.b *, .c *), .d"), [
    ".a:where(.b *, .c *)",
    " .d",
  ]);
  const out = splitComponentCss(
    ":is(.joy-modal, .joy-drawer) .joy-button:hover { color: red; }\n" +
      ".joy-input:where(.joy-modal *, .joy-drawer *) { color: blue; }\n",
  );
  assert.deepStrictEqual([...out.keys()].sort(), ["button", "input"]);
  assert.match(
    out.get("button"),
    /:is\(\.joy-modal, \.joy-drawer\) \.joy-button:hover/,
  );
  assert.match(out.get("input"), /\.joy-input:where/);
  // The F-103 overlay-hover button rule now ships once, in button.css.
  const hits = fs
    .readdirSync(path.resolve(__dirname, "../dist/components"))
    // Other test files re-run build.js in parallel; skip its in-flight `*.tmp` files.
    .filter(
      (f) =>
        f.endsWith(".css") &&
        read(`components/${f}`).includes(
          ":is(.joy-button--outline, .joy-button--ghost):is(:hover",
        ),
    );
  assert.deepStrictEqual(hits, ["button.css"]);
});
