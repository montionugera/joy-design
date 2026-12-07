// F-103 Wave 1A: joy-tokens 0.3.0 (bevel, concentric radii, tracking, overlay motion, tactile press,
// Honey lip, ThinkingDots, tokens.css + components/*.css split with a backward-compatible theme.css).
import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cssSelectors } from "./helpers/css-selectors.js";
import { splitComponentCss } from "../scripts/split-css.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(__dirname, "../dist");
const read = (f) => fs.readFileSync(path.join(dist, f), "utf8");
const theme = read("theme.css");
const tokensCss = read("tokens.css");
const genres = read("genres.css");
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");

function block(css, selector) {
  const src = strip(css);
  const i = src.indexOf(`${selector} {`);
  assert.ok(i !== -1, `missing block ${selector}`);
  return src.slice(i, src.indexOf("}", i));
}
function ruleBody(css, selector) {
  const src = strip(css);
  const i = src.indexOf(`\n${selector} {`);
  assert.ok(i !== -1, `missing rule ${selector}`);
  return src.slice(src.indexOf("{", i) + 1, src.indexOf("}", i));
}

test("bevel, concentric radii and display tracking exist for light and dark", () => {
  const root = block(tokensCss, ":root");
  const dark = block(tokensCss, '[data-theme="dark"]');
  const mediaDark = block(tokensCss, ':root:not([data-theme="light"])');
  assert.match(root, /--joy-border-bevel: rgba\(255, 255, 255, 0\.7\);/);
  assert.match(dark, /--joy-border-bevel: rgba\(255, 255, 255, 0\.14\);/);
  assert.match(mediaDark, /--joy-border-bevel: rgba\(255, 255, 255, 0\.14\);/);
  // Radii and tracking are theme-invariant :root scales, so one declaration serves both themes.
  for (const [name, value] of [
    ["--joy-radius-control-sm", "6px"],
    ["--joy-radius-control", "8px"],
    ["--joy-radius-control-tactile", "12px"],
    ["--joy-radius-card", "12px"],
    ["--joy-radius-overlay", "16px"],
    ["--joy-tracking-display", "-0.028em"],
    ["--joy-tracking-tight", "-0.018em"],
    ["--joy-duration-overlay", "140ms"],
    ["--joy-ease-overlay", "cubic-bezier(0.22, 1, 0.36, 1)"],
  ]) {
    assert.ok(root.includes(`${name}: ${value};`), `${name} must be ${value}`);
    assert.ok(
      !dark.includes(`${name}:`),
      `${name} must not be re-declared per theme`,
    );
  }
});

test("JS exports carry the new tokens", async () => {
  const { tokens } = await import("../dist/index.js");
  assert.strictEqual(tokens["radius-control-tactile"], "12px");
  assert.strictEqual(tokens["tracking-display"], "-0.028em");
  assert.strictEqual(tokens["border-bevel"], "rgba(255, 255, 255, 0.7)");
});

test(".joy-tabular-nums utility is exported in theme.css and components/base.css", () => {
  for (const css of [theme, read("components/base.css")]) {
    assert.match(
      ruleBody(css, ".joy-tabular-nums"),
      /font-variant-numeric: tabular-nums/,
    );
  }
});

test("dist/tokens.css is variables only and under 24 KB; presets live in presets.css", () => {
  const size = Buffer.byteLength(tokensCss);
  // F-119 (fin polarity, border-alpha, color-scheme) added ~2.6 KB to a file that sat at ~20 KB.
  assert.ok(size < 24 * 1024, `tokens.css is ${size} bytes`);
  assert.doesNotMatch(
    strip(tokensCss),
    /\.joy-/,
    "tokens.css carries no component selectors",
  );
  assert.match(read("presets.css"), /\[data-palette="modern"\]/);
  assert.doesNotMatch(tokensCss, /data-palette/);
});

test("dist/theme.css keeps every selector it had in 0.2.2 (backward compatibility)", () => {
  const baseline = fs
    .readFileSync(
      path.join(__dirname, "fixtures/theme-0.2.2-selectors.txt"),
      "utf8",
    )
    .split("\n")
    .filter(Boolean);
  assert.ok(baseline.length > 1000);
  const now = cssSelectors(theme);
  const missing = baseline.filter((s) => !now.has(s));
  assert.deepStrictEqual(missing, []);
});

test("tokens.css + presets.css + components/*.css together carry every theme.css selector", () => {
  const componentsDir = path.join(dist, "components");
  const files = fs.readdirSync(componentsDir).filter((f) => f.endsWith(".css"));
  for (const f of [
    "base.css",
    "button.css",
    "modal.css",
    "drawer.css",
    "popconfirm.css",
    "command-palette.css",
    "card.css",
    "thinking-dots.css",
    "table.css",
  ]) {
    assert.ok(files.includes(f), `components/${f} exists`);
  }
  const union = new Set([
    ...cssSelectors(tokensCss),
    ...cssSelectors(read("presets.css")),
  ]);
  for (const f of files)
    for (const s of cssSelectors(
      fs.readFileSync(path.join(componentsDir, f), "utf8"),
    ))
      union.add(s);
  const missing = [...cssSelectors(theme)].filter((s) => !union.has(s));
  assert.deepStrictEqual(missing, []);
  assert.match(
    fs.readFileSync(path.join(componentsDir, "modal.css"), "utf8"),
    /\.joy-modal-backdrop \{/,
    "sub-blocks fold into their parent",
  );
});

test("package exports expose tokens.css, presets.css and components/*", () => {
  const pkg = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, "../package.json"), "utf8"),
  );
  // F-119 (linear preset, border-alpha, fin polarity, color-scheme) ships in joy-tokens 0.3.4.
  assert.strictEqual(pkg.version, "0.3.4");
  assert.strictEqual(pkg.exports["./theme.css"], "./dist/theme.css");
  assert.strictEqual(pkg.exports["./tokens.css"], "./dist/tokens.css");
  assert.strictEqual(pkg.exports["./presets.css"], "./dist/presets.css");
  assert.strictEqual(pkg.exports["./components/*"], "./dist/components/*");
});

test("splitComponentCss splits @media blocks per component, keeps source order, folds sub-blocks", () => {
  const css = `
@keyframes joy-x { from { opacity: 0; } to { opacity: 1; } }
.joy-modal-backdrop { a: 1; }
.joy-modal { b: 2; }
.joy-modal__close, .joy-drawer__close { c: 3; }
@media (max-width: 480px) {
  .joy-modal { d: 4; }
  .joy-drawer { e: 5; }
}
.joy-tabular-nums { f: 6; }
html { g: 7; }
`;
  const out = splitComponentCss(css);
  assert.deepStrictEqual([...out.keys()].sort(), ["base", "drawer", "modal"]);
  const modal = out.get("modal");
  assert.ok(
    modal.indexOf("a: 1") < modal.indexOf("b: 2") &&
      modal.indexOf("b: 2") < modal.indexOf("c: 3"),
    "source order kept",
  );
  assert.match(
    modal,
    /@media \(max-width: 480px\) \{\n {2}\.joy-modal \{ d: 4; \}\n\}/,
  );
  assert.doesNotMatch(modal, /e: 5/);
  assert.match(out.get("drawer"), /c: 3[\s\S]*e: 5/);
  assert.match(out.get("base"), /@keyframes joy-x[\s\S]*f: 6[\s\S]*g: 7/);
});

test("Modal, Drawer, Popconfirm and CommandPalette sit on the overlay surface with a bevel edge and 140ms out-quint enter/exit", () => {
  for (const sel of [
    ".joy-modal",
    ".joy-drawer",
    ".joy-popconfirm__panel",
    ".joy-command-palette",
  ]) {
    const body = ruleBody(theme, sel);
    assert.match(
      body,
      /background(-color)?: var\(--joy-surface-overlay\)/,
      `${sel} surface`,
    );
    assert.match(
      body,
      /var\(--joy-duration-overlay\) var\(--joy-ease-overlay\)/,
      `${sel} enter motion`,
    );
  }
  for (const sel of [
    ".joy-modal",
    ".joy-popconfirm__panel",
    ".joy-command-palette",
  ]) {
    assert.match(
      ruleBody(theme, sel),
      /border-top-color: var\(--joy-border-bevel\)/,
      `${sel} bevel`,
    );
  }
  assert.match(
    theme,
    /@keyframes joy-overlay-in \{\n {2}from \{ opacity: 0; transform: scale\(0\.97\); \}/,
  );
  assert.match(
    theme,
    /@keyframes joy-overlay-out \{\n {2}from \{ opacity: 1; transform: scale\(1\); \}\n {2}to \{ opacity: 0; transform: scale\(0\.97\); \}/,
  );
  const exit = ruleBody(
    theme,
    '.joy-modal[data-state="closed"],\n.joy-command-palette[data-state="closed"],\n.joy-popconfirm__panel[data-state="closed"]',
  );
  assert.match(
    exit,
    /animation: joy-overlay-out var\(--joy-duration-overlay\) var\(--joy-ease-overlay\) forwards/,
  );
  assert.match(exit, /pointer-events: none/);
  // A finished animation does not restart on a direction flip, so the Drawer exits on its own keyframes.
  assert.match(
    ruleBody(theme, '.joy-drawer[data-state="closed"]'),
    /animation-name: joy-drawer-slide-out-right;/,
  );
  assert.match(
    ruleBody(theme, '.joy-drawer--left[data-state="closed"]'),
    /animation-name: joy-drawer-slide-out-left;/,
  );
  assert.match(
    strip(theme),
    /@media \(max-width: 480px\) \{[^@]*\.joy-drawer\[data-state="closed"\],\n\s*\.joy-drawer--left\[data-state="closed"\] \{\n\s*animation-name: joy-drawer-slide-out-down;/,
  );
  for (const [name, to] of [
    ["right", "translateX\\(100%\\)"],
    ["left", "translateX\\(-100%\\)"],
    ["down", "translateY\\(100%\\)"],
  ]) {
    assert.match(
      theme,
      new RegExp(
        `@keyframes joy-drawer-slide-out-${name} \\{[^}]*\\}\\n {2}to \\{ transform: ${to}; \\}`,
      ),
    );
  }
  const rm = [
    ...strip(theme).matchAll(
      /@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}\n/g,
    ),
  ]
    .map((m) => m[1])
    .join("\n");
  for (const sel of [
    '.joy-modal[data-state="closed"]',
    '.joy-drawer[data-state="closed"]',
    '.joy-popconfirm__panel[data-state="closed"]',
    '.joy-command-palette[data-state="closed"]',
    ".joy-command-palette-backdrop",
    ".joy-command-palette",
  ]) {
    assert.ok(rm.includes(sel), `${sel} has a reduced-motion branch`);
  }
});

test("standard buttons and filter chips press to scale(0.98); reduced motion keeps them still", () => {
  for (const v of ["solid", "outline", "ghost", "danger"]) {
    assert.match(
      theme,
      new RegExp(
        `\\.joy-button--${v}:active:not\\(:disabled\\) \\{ transform: scale\\(0\\.98\\);`,
      ),
      `${v} press`,
    );
  }
  assert.match(
    ruleBody(theme, ".joy-context-filter-bar__chip:active:not(:disabled)"),
    /transform: scale\(0\.98\)/,
  );
  assert.match(
    theme,
    /@media \(prefers-reduced-motion: reduce\) \{\n {2}\.joy-button:active:not\(:disabled\) \{ transform: none; \}/,
  );
});

test("hover inside overlays sinks instead of using --joy-surface-raised (which equals the overlay surface)", () => {
  assert.match(
    theme,
    /:is\(\.joy-modal, \.joy-drawer, \.joy-popconfirm__panel, \.joy-command-palette, \.joy-overlay\) :is\(\.joy-button--outline, \.joy-button--ghost\):is\(:hover, \.joy-button--demo-hover\):not\(:disabled\) \{ background-color: var\(--joy-surface-sunken\); \}/,
  );
  assert.match(
    ruleBody(theme, ".joy-select__option:hover,\n.joy-select__option--active"),
    /background: var\(--joy-surface-sunken\)/,
  );
  assert.match(
    ruleBody(
      theme,
      ".joy-dropdown__item:hover,\n.joy-dropdown__item:focus-visible",
    ),
    /background-color: var\(--joy-surface-sunken\)/,
  );
});

test("interactive Card shifts its border (and elevation) on hover and focus-within", () => {
  assert.match(
    ruleBody(theme, ".joy-card"),
    /border-top-color: var\(--joy-border-bevel\)/,
  );
  const hover = ruleBody(
    theme,
    ".joy-card--interactive:hover,\n.joy-card--interactive:focus-within",
  );
  assert.match(hover, /border-color: var\(--joy-border-strong\)/);
  assert.match(hover, /box-shadow: var\(--joy-elevation-2\)/);
});

test("ThinkingDots CSS: 0/140/280ms stagger, -3px lift, opacity-only under reduced motion", () => {
  assert.match(
    theme,
    /@keyframes joy-thinking-dot \{[^}]*\}[^}]*30% \{ transform: translateY\(-3px\); opacity: 1; \}/,
  );
  assert.match(
    theme,
    /\.joy-thinking-dots__dot:nth-child\(2\) \{ animation-delay: 140ms; \}/,
  );
  assert.match(
    theme,
    /\.joy-thinking-dots__dot:nth-child\(3\) \{ animation-delay: 280ms; \}/,
  );
  assert.match(
    theme,
    /@keyframes joy-thinking-dot-fade \{\n {2}0%, 60%, 100% \{ opacity: 0\.35; \}\n {2}30% \{ opacity: 1; \}/,
  );
  assert.match(
    theme,
    /@media \(prefers-reduced-motion: reduce\) \{\n {2}\.joy-thinking-dots__dot \{\n {4}animation-name: joy-thinking-dot-fade;/,
  );
});

test("Honey solid and outline buttons have a tactile lip at rest, hover and press; no forced nowrap; reduced motion has no transform", () => {
  const src = strip(genres);
  const base =
    '[data-palette="honey"] :is(.joy-button--solid, .joy-button--outline):not(:disabled):not([aria-disabled="true"])';
  const rest = ruleBody(src, base);
  assert.match(rest, /border: 2px solid var\(--joy-button-lip\)/);
  assert.match(rest, /box-shadow: 0 4px 0 var\(--joy-button-lip\)/);
  assert.match(rest, /transition: transform 220ms /);
  const hover = ruleBody(src, `${base}:is(:hover, .joy-button--demo-hover)`);
  assert.match(hover, /transform: translateY\(-1px\)/);
  assert.match(hover, /box-shadow: 0 5px 0 var\(--joy-button-lip\)/);
  const active = ruleBody(src, `${base}:active`);
  assert.match(active, /transform: translateY\(3px\)/);
  assert.match(active, /box-shadow: 0 1px 0 var\(--joy-button-lip\)/);
  assert.match(active, /transition-duration: 80ms/);
  assert.match(
    ruleBody(
      src,
      '[data-palette="honey"] :is(.joy-button--solid, .joy-button--outline)',
    ),
    /border-width: 2px/,
    "same rim width when disabled, so toggling disabled does not resize the button",
  );
  assert.match(
    src,
    /\[data-palette="honey"\], :root\[data-palette="honey"\] \{[^}]*--joy-button-lip: #/,
  );
  assert.match(
    src,
    /\[data-theme="dark"\]\[data-palette="honey"\], \[data-theme="dark"\] \[data-palette="honey"\] \{[^}]*--joy-button-lip: #/,
  );
  // The genre-wide nowrap rule no longer covers Honey, and Honey buttons wrap.
  const nowrapRule = src.match(
    /:is\(([^)]*\[data-palette="studio"\][^)]*)\) \.joy-button \{\n {2}white-space: nowrap;/,
  );
  assert.ok(nowrapRule, "genre nowrap rule exists");
  assert.doesNotMatch(nowrapRule[1], /honey/);
  assert.match(
    ruleBody(src, '[data-palette="honey"] .joy-button'),
    /white-space: normal/,
  );
  const rm = src.slice(
    src.indexOf(`@media (prefers-reduced-motion: reduce) {\n  ${base}`),
  );
  assert.match(rm.slice(0, rm.indexOf("\n}\n")), /transform: none/);
  // Disabled Honey buttons are not matched, so theme.css's flat disabled state wins.
  assert.ok(base.includes(':not(:disabled):not([aria-disabled="true"])'));
});
