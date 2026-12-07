import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

test('compiled tokens exist and contain critical joy variables and enterprise components', () => {
  const css = fs.readFileSync(path.resolve('./dist/theme.css'), 'utf8');
  assert.ok(css.includes('--joy-color-brand-primary:') || css.includes('--joy-accent-default: #c49a3a;'), 'brand primary must exist with canonical gold-400');
  assert.ok(css.includes('--joy-space-4: 16px;') || css.includes('--joy-spacing-4: 16px;'), 'spacing-4 must exist');
  assert.ok(css.includes('--joy-radius-control: 6px;') || css.includes('--joy-radius-md:'), 'radius-md must exist');
  assert.ok(css.includes('--joy-duration-fast: 150ms;') || css.includes('--joy-motion-duration-fast: 150ms;'), 'motion fast duration must exist');
  assert.ok(css.includes('--joy-shadow-overlay:'), 'shadow overlay must exist');
  assert.ok(css.includes('.joy-modal'), 'modal styles must be compiled into theme.css');
  assert.ok(css.includes('.joy-dropdown'), 'dropdown styles must be compiled into theme.css');
  assert.ok(css.includes('.joy-tabs'), 'tabs styles must be compiled into theme.css');
  assert.ok(css.includes('.joy-tooltip'), 'tooltip styles must be compiled into theme.css');

  // Wave 1 Assertions
  assert.ok(css.includes('[data-theme="dark"]'), 'dark mode palette override must exist');
  assert.ok(css.includes('.joy-select'), 'select component styles must exist');
  assert.ok(css.includes('.joy-checkbox'), 'checkbox component styles must exist');
  assert.ok(css.includes('.joy-radio-group'), 'radio group styles must exist');
  assert.ok(css.includes('.joy-drawer'), 'drawer panel styles must exist');
  assert.ok(css.includes('.joy-toast-container'), 'toast notifications container styles must exist');

  // Wave 2 Assertions (Financial Suite & Skeletons)
  assert.ok(css.includes('.joy-table-cell--flash-up'), 'table ticker flash-up must exist');
  assert.ok(css.includes('.joy-table-cell--flash-down'), 'table ticker flash-down must exist');
  assert.ok(css.includes('.joy-table-th--sortable'), 'table sortable header styles must exist');
  assert.ok(css.includes('.joy-pagination'), 'pagination container styles must exist');
  assert.ok(css.includes('.joy-skeleton'), 'skeleton loader styles must exist');

  // Wave 3 Assertions (Enterprise Polish & A11y)
  assert.ok(css.includes(':focus-visible'), 'WCAG 2.2 focus rings must exist');
  assert.ok(css.includes('.joy-props-table'), 'props documentation table styles must exist');

  // Wave 4 Assertions (Ant Design Parity: Upload, Avatar, Slider, MarkdownViewer, Micro-animations)
  assert.ok(css.includes('.joy-upload'), 'upload styles must exist');
  assert.ok(css.includes('.joy-avatar'), 'avatar styles must exist');
  assert.ok(css.includes('.joy-slider'), 'slider styles must exist');
  assert.ok(css.includes('.joy-markdown'), 'markdown viewer styles must exist');
  assert.ok(css.includes('.joy-button--wave'), 'button wave micro-animation must exist');

  // Wave 5 Assertions (Landing Page Architecture & Enterprise Workflow Suite)
  assert.ok(css.includes('.joy-bento-grid'), 'bento grid styles must exist');
  assert.ok(css.includes('.joy-bento-card--col-6'), 'bento card col-6 must exist');
  assert.ok(css.includes('.joy-bento-card--col-8'), 'bento card col-8 must exist');
  assert.ok(css.includes('.joy-bento-card--col-12'), 'bento card col-12 must exist');
  assert.ok(css.includes('.joy-bento-card--col-span-2'), 'bento card col-span-2 compatibility must exist');
  assert.ok(css.includes('.joy-hero'), 'hero section styles must exist');
  assert.ok(css.includes('.joy-pricing-matrix'), 'pricing matrix styles must exist');
  assert.ok(css.includes('.joy-testimonial-card'), 'testimonial card styles must exist');
  assert.ok(css.includes('.joy-steps'), 'steps workflow styles must exist');
  assert.ok(css.includes('.joy-timeline'), 'timeline audit styles must exist');
  assert.ok(css.includes('.joy-result'), 'result feedback styles must exist');

  // Wave 6 Assertions (Financial Charts & Layout Primitives)
  assert.ok(css.includes('.joy-chart'), 'chart engine styles must exist');
  assert.ok(css.includes('.joy-chart__hud'), 'chart floating HUD styles must exist');
  assert.ok(css.includes('.joy-divider'), 'divider styles must exist');
  assert.ok(css.includes('.joy-flex'), 'flex styles must exist');
  assert.ok(css.includes('.joy-space'), 'space styles must exist');
  assert.ok(css.includes('.joy-splitter'), 'splitter styles must exist');
  assert.ok(css.includes('.joy-statistic'), 'statistic styles must exist');
  assert.ok(css.includes('.joy-tag'), 'tag styles must exist');
  assert.ok(css.includes('.joy-segmented'), 'segmented styles must exist');

  // Wave 7 Assertions (Form Suite & Advanced Data Entry)
  assert.ok(css.includes('.joy-form'), 'form styles must exist');
  assert.ok(css.includes('.joy-input-number'), 'input-number styles must exist');
  assert.ok(css.includes('.joy-rate'), 'rate styles must exist');
  assert.ok(css.includes('.joy-mentions'), 'mentions styles must exist');
  assert.ok(css.includes('.joy-time-picker'), 'time-picker styles must exist');
  assert.ok(css.includes('.joy-transfer'), 'transfer styles must exist');

  // Wave 8 Assertions (Navigation & Feedback Suite)
  assert.ok(css.includes('.joy-menu'), 'menu styles must exist');
  assert.ok(css.includes('.joy-anchor'), 'anchor styles must exist');
  assert.ok(css.includes('.joy-message'), 'message styles must exist');
  assert.ok(css.includes('.joy-notification'), 'notification styles must exist');
  assert.ok(css.includes('.joy-popconfirm'), 'popconfirm styles must exist');
  assert.ok(css.includes('.joy-spin'), 'spin styles must exist');
  // Optical Alignment & Form Suite Polish
  assert.ok(css.includes('justify-content: flex-end'), 'horizontal form labels must be right-aligned');
  assert.ok(css.includes('-webkit-appearance: none'), 'select controls must reset webkit appearance');
  assert.ok(css.includes('.joy-form-item--horizontal .joy-form-item__label::after'), 'horizontal form labels must support colon punctuation');

  // Gate 0: Canonical Brand Invariants
  assert.ok(css.includes('--navy-500: #14253e;'), 'canonical navy-500 token must exist');
  assert.ok(css.includes('--gold-400: #c49a3a;'), 'canonical gold-400 token must exist');
  assert.ok(css.includes('--cream-100: #f8f3e8;'), 'canonical cream-100 token must exist');
  assert.ok(css.includes('--ink-500: #1f1c13;'), 'canonical ink-500 token must exist');
  assert.ok(css.includes('--joy-surface-canvas:'), 'semantic surface-canvas token must exist');
  assert.ok(css.includes('--joy-surface-card:'), 'semantic surface-card token must exist');
  assert.ok(css.includes('--joy-border:'), 'semantic border token must exist');
  assert.ok(css.includes('--joy-text-primary:'), 'semantic text-primary token must exist');
});

test('zero raw OS emojis across all packages source code', () => {
  const EMOJI_REGEX = /[\u2300-\u23FF\u2600-\u27BF\uD800-\uDBFF\uDC00-\uDFFF]/;
  const packagesDir = path.resolve('../');
  const violations = [];

  function scanDir(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        scanDir(fullPath);
      } else if (/\.(tsx?|svelte|jsx?|css)$/.test(entry.name)) {
        const content = fs.readFileSync(fullPath, 'utf8');
        if (EMOJI_REGEX.test(content)) {
          violations.push(fullPath);
        }
      }
    }
  }

  scanDir(packagesDir);
  assert.strictEqual(violations.length, 0, `Violations of Zero Emoji Policy found in: ${violations.join(', ')}`);
});

test('reduced motion uses valid CSS selectors and zero invalid .joy-* wildcards', () => {
  const css = fs.readFileSync(path.resolve('./dist/theme.css'), 'utf8');
  assert.ok(!css.includes('.joy-*'), 'theme.css must not contain invalid .joy-* wildcard selector');
  assert.ok(css.includes('[class*="joy-"]'), 'theme.css must use valid [class*="joy-"] selector in reduced motion');
});

test('index.d.ts provides strongly typed tokens without loose index signature and deprecates aliases', () => {
  const dts = fs.readFileSync(path.resolve('./dist/index.d.ts'), 'utf8');
  assert.ok(!dts.includes('[key: string]: string;'), 'index.d.ts must not contain [key: string]: string index signature');
  assert.ok(dts.includes('export interface JoyTokens {'), 'index.d.ts must declare JoyTokens interface');
  assert.ok(dts.includes('export type JoyTokenName = keyof JoyTokens;'), 'JoyTokenName must be keyof JoyTokens');
  assert.ok(dts.includes("'color-brand-primary': string;"), 'legacy alias color-brand-primary must exist');
  assert.ok(dts.includes("@deprecated Use 'accent-default' instead"), 'legacy alias must have @deprecated JSDoc pointing to new token');
});

test('bauhaus joy-coach tokens and 5 palette presets exist in theme.css', () => {
  const css = fs.readFileSync(path.resolve('./dist/theme.css'), 'utf8');

  // Clay scale tokens
  assert.ok(css.includes('--joy-color-clay-400: #A85A34;') || css.includes('--joy-color-clay-400: #a85a34;'), 'clay-400 primitive must exist');
  assert.ok(css.includes('--joy-court:'), 'court semantic token must exist');
  assert.ok(css.includes('--joy-surface-clay-bg:'), 'surface-clay-bg semantic token must exist');
  assert.ok(css.includes('--joy-surface-grass-bg:'), 'surface-grass-bg semantic token must exist');
  assert.ok(css.includes('--joy-result-won:'), 'result-won semantic token must exist');
  assert.ok(css.includes('--joy-result-title:'), 'result-title semantic token must exist');
  assert.ok(css.includes('--joy-font-display:'), 'font-display Cormorant serif token must exist');

  // 6 Palette Presets & Outdoor High-Noon Mode in theme.css
  assert.ok(css.includes('[data-palette="classic"]'), 'classic palette preset must exist');
  assert.ok(css.includes('[data-palette="bauhaus-primary"]'), 'bauhaus-primary palette preset must exist');
  assert.ok(css.includes('[data-palette="clay-court"]'), 'clay-court palette preset must exist');
  assert.ok(css.includes('[data-palette="nordic-slate"]'), 'nordic-slate palette preset must exist');
  assert.ok(css.includes('[data-palette="verdant-lawn"]'), 'verdant-lawn palette preset must exist');
  assert.ok(css.includes('[data-palette="outdoor"]'), 'outdoor palette preset must exist');
  assert.ok(css.includes('[data-mode="outdoor"]'), 'data-mode="outdoor" selector must exist');
  assert.ok(css.includes('--joy-elevation-bevel:'), 'elevation-bevel token must exist');
  assert.ok(css.includes('.joy-tabular-nums'), '.joy-tabular-nums utility must exist');
  assert.ok(css.includes('.joy-bevel'), '.joy-bevel utility must exist');
});

test('I-108 modern preset emits non-breaking CSS and typed JS/CJS/d.ts exports', async () => {
  const css = fs.readFileSync(path.resolve('./dist/theme.css'), 'utf8');
  const dts = fs.readFileSync(path.resolve('./dist/index.d.ts'), 'utf8');
  const { presets } = await import('../dist/index.js');

  // Existing :root defaults remain intact
  assert.ok(css.includes('--joy-color-cream-100: #f8f3e8;'), ':root cream-100 must remain untouched');
  // 0.3.0 concentric radii (F-103): control is 8px, the old 6px lives on as control-sm.
  assert.ok(css.includes('--joy-radius-control: 8px;'), ':root radius-control must be 8px');
  assert.ok(css.includes('--joy-radius-control-sm: 6px;'), ':root radius-control-sm must be 6px');
  assert.ok(css.includes('--joy-radius-card: 12px;'), ':root radius-card must remain 12px');

  // CSS modern preset selectors & tokens
  assert.ok(css.includes('[data-palette="modern"], :root[data-palette="modern"]'), 'modern light selector must exist');
  assert.ok(css.includes('[data-theme="dark"][data-palette="modern"]'), 'modern dark selector must exist');
  assert.ok(css.includes(':root:not([data-theme="light"])[data-palette="modern"]'), 'modern prefers-color-scheme dark selector must exist');
  for (const needle of [
    '--joy-surface-canvas: #F3F5F9;',
    '--joy-surface-canvas: #0A121F;',
    '--joy-surface-card: #111B2B;',
    '--joy-accent-default: #DAB362;',
    '--joy-status-warning-fg: #AD4A00;',
    '--joy-status-warning-fg: #F2884A;',
    '--joy-seam-a: #E0B03A;',
    '--joy-seam-b: #AE7D0E;',
    '--joy-seam-a: #F0CC7A;',
    '--joy-seam-b: #B8892B;',
    '--joy-sky-1: #0B1226;',
    '--joy-sky-6: #F2C078;',
    '--joy-radius-control: 3px;',
    '--joy-radius-card: 4px;',
    '--joy-gradient-first-light: linear-gradient(172deg in oklab, #0B1226 0%, #101B38 46%, #2A2014 56%, #4A2A14 63%, #C7743F 80%, #F2C078 100%);',
  ]) {
    assert.ok(css.includes(needle), `theme.css missing ${needle}`);
  }

  // JS/TS exports
  assert.ok(presets?.modern?.light, 'ESM presets.modern.light must exist');
  assert.ok(presets?.modern?.dark, 'ESM presets.modern.dark must exist');
  assert.strictEqual(presets.modern.light['surface-canvas'], '#F3F5F9');
  assert.strictEqual(presets.modern.dark['surface-canvas'], '#0A121F');
  assert.strictEqual(presets.modern.light['radius-control'], '3px');
  assert.strictEqual(presets.modern.light['radius-card'], '4px');
  assert.ok(dts.includes('export interface JoyPresetModern'), 'index.d.ts must declare JoyPresetModern');
  assert.ok(dts.includes('export declare const presets: JoyPresets;'), 'index.d.ts must export typed presets');
  assert.ok(!dts.includes('[key: string]: string;'), 'index.d.ts must remain free of loose index signatures');
});




test('F-119 color-scheme, border-alpha, fin tokens and linear preset reach tokens.css and theme.css', () => {
  for (const file of ['tokens.css', 'theme.css']) {
    const css = fs.readFileSync(path.resolve('./dist', file), 'utf8');
    assert.match(css, /:root \{\n  color-scheme: light;/, `${file} :root declares color-scheme: light`);
    assert.match(css, /\[data-theme="light"\] \{\n  color-scheme: light;\n\}/, `${file} [data-theme=light] declares color-scheme: light`);
    assert.match(css, /\[data-theme="dark"\] \{\n  color-scheme: dark;/, `${file} [data-theme=dark] declares color-scheme: dark`);
    assert.match(css, /@media \(prefers-color-scheme: dark\) \{\n  :root:not\(\[data-theme="light"\]\) \{\n    color-scheme: dark;/, `${file} media-dark declares color-scheme: dark`);

    const lightRoot = /:root \{([^}]+)\}/.exec(css)[1];
    const darkRoot = /\[data-theme="dark"\] \{([^}]+)\}/.exec(css)[1];
    for (const [body, rgb] of [[lightRoot, '20, 37, 62'], [darkRoot, '255, 255, 255']]) {
      for (const [k, a] of [['subtle', '0.08'], ['default', '0.14'], ['strong', '0.24']]) {
        assert.ok(body.includes(`--joy-border-alpha-${k}: rgba(${rgb}, ${a});`), `${file} --joy-border-alpha-${k} rgba(${rgb}, ${a})`);
      }
      for (const s of ['up', 'down', 'long', 'short', 'flat']) {
        assert.match(body, new RegExp(`--joy-fin-${s}: #[0-9a-f]{6};`), `${file} --joy-fin-${s}`);
        assert.match(body, new RegExp(`--joy-fin-${s}-bg: #[0-9a-f]{6};`), `${file} --joy-fin-${s}-bg`);
      }
    }
    assert.ok(lightRoot.includes('--joy-fin-up: #0d7140;') && darkRoot.includes('--joy-fin-up: #34d399;'), `${file} locked fin-up values`);
    assert.doesNotMatch(css, /--joy-fin-colorblind/, `${file} emits no stray --joy-fin-colorblind-* vars`);
  }
  const presetsCss = fs.readFileSync(path.resolve('./dist/presets.css'), 'utf8');
  assert.ok(presetsCss.includes('[data-palette="linear"], :root[data-palette="linear"] {'), 'linear light block');
  assert.ok(presetsCss.includes('[data-theme="dark"][data-palette="linear"], [data-theme="dark"] [data-palette="linear"] {'), 'linear dark block');
  assert.ok(presetsCss.includes(':root:not([data-theme="light"])[data-palette="linear"]'), 'linear prefers-color-scheme dark block');
  assert.ok(fs.readFileSync(path.resolve('./dist/index.d.ts'), 'utf8').includes("'linear': JoyPresetLinear;"), 'typed linear preset');
});

test('F-120 colorblind fin-mode on an ancestor reaches nested [data-theme="dark"] regions; no light reset', () => {
  const tokens = JSON.parse(fs.readFileSync(path.resolve('./src/tokens.json'), 'utf8'));
  const decls = (mode) => Object.entries(tokens['fin-colorblind'][mode]).map(([k, t]) => `--joy-fin-${k}: ${t.value};`);
  for (const file of ['theme.css', 'tokens.css']) {
    const css = fs.readFileSync(path.resolve('./dist', file), 'utf8');
    // A nested [data-theme="light"] keeps its dark ancestor's surfaces, so light fin values there would fail contrast.
    assert.ok(!css.includes('[data-fin-mode="colorblind"] [data-theme="light"]'), `${file} has no colorblind light reset`);
    for (const [sel, mode] of [['[data-fin-mode="colorblind"] [data-theme="dark"]', 'dark']]) {
      const at = css.indexOf(sel);
      assert.ok(at >= 0, `${file} has ${sel.trim()}`);
      const body = css.slice(css.indexOf('{', at), css.indexOf('}', at));
      for (const d of decls(mode)) assert.ok(body.includes(d), `${file} ${sel.trim()} declares ${d}`);
    }
  }
  assert.strictEqual(tokens['fin-colorblind'].light.down.value, '#a63a00');
});
