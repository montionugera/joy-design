#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const COMPONENTS = [
  'Button',
  'Input',
  'InputNumber',
  'Select',
  'Checkbox',
  'Switch',
  'RadioGroup',
  'Slider',
  'Rate',
  'Segmented',
  'Form',
  'FormItem',
  'DatePicker',
  'TimePicker',
  'DateRangePicker',
  'Mentions',
  'Upload',
  'TreeSelect',
  'Cascader',
  'Transfer',
  'MarkdownEditor',
  // Wave 3 (F-038)
  'Alert',
  'Anchor',
  'Avatar',
  'AvatarGroup',
  'Badge',
  'Breadcrumb',
  'Divider',
  'Drawer',
  'Dropdown',
  'EmptyState',
  'Flex',
  'Image',
  'ImagePreview',
  'MarkdownViewer',
  'Menu',
  'Message',
  'MetricTile',
  'Modal',
  'Notification',
  'Pagination',
  'Popconfirm',
  'Progress',
  'Result',
  'Skeleton',
  'Space',
  'Spin',
  'Splitter',
  'StatCard',
  'Statistic',
  'Steps',
  'Table',
  'Tabs',
  'Tag',
  'ThinkingDots',
  'Timeline',
  'Toast',
  'Tooltip',
  'BarChart',
  'LineChart',
  'CandlestickChart',
  // Wave 4 (F-039)
  'HeroSection',
  'CTASection',
  'PricingCard',
  'PricingMatrix',
  'FeatureCard',
  'FeatureGrid',
  'BentoCard',
  'BentoGrid',
  'LogoCloud',
  'StatsSection',
  'TestimonialCard',
  'FAQSection',
  'SiteFooter',
  'LandingPage',
  // internal (not exported): the action button both landing twins render; no ref/rest by design
  'LandingAction',
  // F-043
  'BrandMark',
  'Wordmark',
  'Ribbon',
  'BrandBanner',
  // F-049
  'VoiceCard',
  'PerformanceFigure',
  'PerformanceBars',
  'DenseRow',
  'MonoChip',
  'TrendLine',
  'Emblem',
  // F-052
  'CourtRadar',
  'MatchScoreboard',
  'ChronometerDial',
  'TelemetryStrip',
  'CommandIsland',
  // F-072
  'CodeBlock',
  'PolyglotCodeTabs',
  'MermaidViewer',
  // F-093
  'SoundController',
  'SoundTile',
  'AudioPlayer',
  'FilterChips',
  'InspectorPane',
  'CommandPalette'
];

// React components that must use React.forwardRef and spread rest props onto a
// JSX element. Notification and Popconfirm are excluded because they already
// use React.forwardRef (they do not spread rest props, but that is out of scope
// for this list).
export const REF_FORWARDING = [
  'Alert',
  'AvatarGroup',
  'Badge',
  'Breadcrumb',
  'Drawer',
  'Dropdown',
  'EmptyState',
  'ImagePreview',
  'MarkdownViewer',
  'MetricTile',
  'Modal',
  'Pagination',
  'Progress',
  'Skeleton',
  'StatCard',
  'Table',
  'Tabs',
  'ThinkingDots',
  'Toast',
  'Tooltip',
  // Wave 4 (F-039)
  'HeroSection',
  'CTASection',
  'PricingCard',
  'PricingMatrix',
  'FeatureCard',
  'FeatureGrid',
  'BentoCard',
  'BentoGrid',
  'LogoCloud',
  'StatsSection',
  'TestimonialCard',
  'FAQSection',
  'SiteFooter',
  'LandingPage',
  // F-049
  'VoiceCard',
  'PerformanceFigure',
  'PerformanceBars',
  'DenseRow',
  'MonoChip',
  'TrendLine',
  'Emblem',
  // F-052
  'CourtRadar',
  'MatchScoreboard',
  'ChronometerDial',
  'TelemetryStrip',
  'CommandIsland',
  // F-072
  'CodeBlock',
  'PolyglotCodeTabs',
  'MermaidViewer',
  // F-093
  'SoundController',
  'SoundTile',
  'AudioPlayer',
  'FilterChips',
  'InspectorPane',
  'CommandPalette'
];

// Svelte components that must destructure `ref = $bindable(null)`, spread
// `{...rest}` on the root element and expose the root via `bind:this={ref}`.
// Starts empty: each landing lane appends its own names in the commit that
// makes them clean, so the gate never goes red ahead of the code.
export const SVELTE_REF_REST = [
  // Wave 4 (F-039)
  'HeroSection',
  'CTASection',
  'PricingCard',
  'PricingMatrix',
  'FeatureCard',
  'FeatureGrid',
  'BentoCard',
  'BentoGrid',
  'LogoCloud',
  'StatsSection',
  'TestimonialCard',
  'FAQSection',
  'SiteFooter',
  'LandingPage',
  // F-049
  'VoiceCard',
  'PerformanceFigure',
  'PerformanceBars',
  'DenseRow',
  'MonoChip',
  'TrendLine',
  'Emblem',
  // F-052
  'CourtRadar',
  'MatchScoreboard',
  'ChronometerDial',
  'TelemetryStrip',
  'CommandIsland',
  // F-072
  'CodeBlock',
  'PolyglotCodeTabs',
  'MermaidViewer',
  // F-093
  'SoundController',
  'SoundTile',
  'AudioPlayer',
  'FilterChips',
  'InspectorPane',
  'CommandPalette'
];

// Non-handler aliases between the twins (Svelte `class` is React `className`).
export const NORMALISE = {
  class: 'className'
};

// Structural hook classes: they exist identically in BOTH twins so consumers can
// target them, but they are intentionally unstyled (no theme.css rule). The
// "undefined class" check skips them only while the class is present in both
// twins, so a hook that drifts into one twin still fails (twin class-diff and
// undefined-class check). Do not add a class here to silence a missing style.
export const STRUCTURAL_CLASSES = new Set([
  'joy-dropdown-trigger',
  'joy-markdown__pre',
  'joy-markdown__table',
  'joy-menu__item-icon',
  'joy-menu__item-text',
  'joy-message__content',
  'joy-statistic__value',
  'joy-tab-content',
  'joy-tabs-container'
]);

// Canonical prop name used for comparison. Handler props (`onX`) compare
// case-insensitively because Svelte 5 spells them `onclose` and React `onClose`.
export function normaliseProp(name) {
  if (/^on[a-z]/i.test(name)) return name.toLowerCase();
  return NORMALISE[name] || name;
}

export const HTML_INHERITED = [
  'value',
  'placeholder',
  'disabled',
  'readonly',
  'type',
  'name',
  'id',
  'min',
  'max',
  'step',
  'multiple',
  'accept',
  'onChange',
  'onInput',
  'onClick',
  'onSubmit',
  'style',
  'className',
  'children',
  'ref'
];

// Extra attributes inherited only from React.ImgHTMLAttributes (kept out of HTML_INHERITED
// so a div-based component cannot satisfy a Svelte `src`/`alt` prop by accident).
const IMG_INHERITED = ['alt', 'src'];

const HTML_INHERITED_NORMALISED = new Set(HTML_INHERITED.map(normaliseProp));

export const CONTRACT = {
  Button: [
    'variant',
    'size',
    'disabled',
    'loading',
    'block',
    'iconOnly',
    'type',
    'iconStart',
    'iconEnd',
    'onClick',
    'children',
    'className',
    'ref'
  ],
  Input: [
    'value',
    'placeholder',
    'disabled',
    'readonly',
    'error',
    'success',
    'message',
    'size',
    'type',
    'id',
    'name',
    'prefix',
    'suffix',
    'onInput',
    'onChange'
  ],
  InputNumber: [
    'value',
    'min',
    'max',
    'step',
    'precision',
    'disabled',
    'readonly',
    'error',
    'size',
    'placeholder',
    'id',
    'name',
    'onChange'
  ],
  Select: [
    'value',
    'options',
    'placeholder',
    'disabled',
    'error',
    'message',
    'size',
    'name',
    'id',
    'onChange'
  ],
  Checkbox: [
    'checked',
    'indeterminate',
    'disabled',
    'name',
    'id',
    'value',
    'label',
    'onChange',
    'children'
  ],
  Switch: ['checked', 'disabled', 'label', 'size', 'id', 'name', 'onChange'],
  RadioGroup: [
    'name',
    'value',
    'options',
    'direction',
    'disabled',
    'error',
    'message',
    'onChange'
  ],
  Slider: [
    'value',
    'min',
    'max',
    'step',
    'disabled',
    'showTooltip',
    'label',
    'onChange'
  ],
  Rate: [
    'count',
    'value',
    'allowHalf',
    'disabled',
    'readonly',
    'label',
    'onChange'
  ],
  Segmented: ['options', 'value', 'disabled', 'size', 'onChange'],
  Form: [
    'layout',
    'colon',
    'labelAlign',
    'labelWidth',
    'disabled',
    'onSubmit',
    'children'
  ],
  FormItem: [
    'label',
    'name',
    'required',
    'colon',
    'labelAlign',
    'labelWidth',
    'error',
    'help',
    'rules',
    'layout',
    'children'
  ],
  DatePicker: [
    'value',
    'min',
    'max',
    'placeholder',
    'disabled',
    'error',
    'size',
    'id',
    'onChange'
  ],
  TimePicker: ['value', 'format', 'placeholder', 'disabled', 'id', 'onChange'],
  DateRangePicker: [
    'value',
    'min',
    'max',
    'disabled',
    'error',
    'startId',
    'endId',
    'onChange'
  ],
  Mentions: [
    'value',
    'prefix',
    'options',
    'placeholder',
    'rows',
    'disabled',
    'onChange',
    'onSelect'
  ],
  Upload: [
    'fileList',
    'dragger',
    'accept',
    'multiple',
    'disabled',
    'title',
    'hint',
    'onChange',
    'onRemove'
  ],
  TreeSelect: [
    'treeData',
    'value',
    'defaultValue',
    'multiple',
    'placeholder',
    'allowClear',
    'disabled',
    'treeDefaultExpandAll',
    'onChange'
  ],
  Cascader: [
    'options',
    'value',
    'defaultValue',
    'placeholder',
    'allowClear',
    'disabled',
    'changeOnSelect',
    'displayRender',
    'onChange'
  ],
  Transfer: ['dataSource', 'targetKeys', 'titles', 'disabled', 'onChange'],
  MarkdownEditor: [
    'value',
    'defaultValue',
    'height',
    'mode',
    'placeholder',
    'readOnly',
    'onChange'
  ]
};

function extractBraceBlock(src, startIdx) {
  const openBrace = src.indexOf('{', startIdx);
  if (openBrace === -1) return '';
  let depth = 1;
  let i = openBrace + 1;
  while (i < src.length && depth > 0) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') depth--;
    i++;
  }
  return src.slice(openBrace + 1, i - 1);
}

export function classes(src) {
  const cleaned = src
    .replace(/\$\{[^"'`}]*\}/g, '*')
    .replace(/\{[^"'`}]*\}/g, '*');
  // Two kinds of token are extracted besides plain classes so a ONE-twin difference still
  // shows in the twin class diff, but neither needs a theme.css rule (see needsThemeRule):
  //  - CSS custom properties, kept with their leading dashes: `--joy-space-gap`
  //  - dynamic prefixes (a match followed by `-`, `_` or a template hole), kept with a trailing
  //    `*`: `joy-progress--status-${x}` -> `joy-progress--status-*`
  //  - A `joy-` preceded by `/`, a word char or `-` is not a class: package specifiers such as
  //    `@montionugera/joy-icons/react` and longer names like `foo-joy-x` are skipped
  const re = /(?<![\w/-])(?:--)?joy-[a-z0-9]+(?:[_-]+[a-z0-9]+)*/g;
  const out = new Set();
  let m;
  while ((m = re.exec(cleaned)) !== null) {
    const next = cleaned[m.index + m[0].length];
    if (next === '-' || next === '_') out.add(`${m[0]}${next}*`);
    else if (next === '*') out.add(`${m[0]}*`);
    else out.add(m[0]);
  }
  return out;
}

// Only real, fully spelled class names need a `.joy-*` rule in theme.css.
export function needsThemeRule(token) {
  return !token.startsWith('--') && !token.endsWith('*');
}

// Raw (un-normalised) names declared in `interface Props` / `export interface <X>Props`.
const propNames = (block) => [...block.matchAll(/^\s*([A-Za-z][A-Za-z0-9]*)\??\s*:/gm)].map((m) => m[1]);

export function svelteRawProps(src) {
  const startIdx = src.indexOf('interface Props');
  return propNames(startIdx !== -1 ? extractBraceBlock(src, startIdx) : '');
}

export function reactRawProps(componentName, src) {
  const declRegex = new RegExp(`export\\s+interface\\s+${componentName}Props\\b`);
  const match = src.match(declRegex);
  return propNames(match ? extractBraceBlock(src, match.index) : '');
}

export function svelteProps(src) {
  return new Set(svelteRawProps(src).map(normaliseProp));
}

export function reactPropsExplicit(componentName, src) {
  return new Set(reactRawProps(componentName, src).map(normaliseProp));
}

// Handler casing convention (per side). The twins compare handlers case-insensitively, but each
// side keeps its own spelling: Svelte handler props are all lower-case (`onclose`), React handler
// props are camelCase (`onClose`). Returns the declared handler props that break the convention.
export function handlerCasingViolations(side, rawNames) {
  return rawNames
    .filter((n) => /^on[a-z]/i.test(n))
    .filter((n) => (side === 'svelte' ? n !== n.toLowerCase() : !/^on[A-Z]/.test(n)))
    .filter((n) => !HANDLER_CASING_EXCEPTIONS.has(n))
    .sort();
}

// Narrow, documented exceptions to the handler casing convention: prop names that look like a
// handler by pattern but are not event handlers. Keep this empty unless a real case needs it.
export const HANDLER_CASING_EXCEPTIONS = new Set([]);

export function reactProps(componentName, src) {
  const names = new Set(reactPropsExplicit(componentName, src));
  const extendsClause = (base) =>
    new RegExp(
      `export\\s+interface\\s+${componentName}Props(?:<[^{]*?>)?\\s+extends\\s+[^{]*React\\.${base}`
    ).test(src);
  if (extendsClause('\\w*HTMLAttributes')) {
    for (const p of HTML_INHERITED) names.add(normaliseProp(p));
  }
  if (extendsClause('ImgHTMLAttributes')) {
    for (const p of IMG_INHERITED) names.add(p);
  }
  // React `ref` arrives through forwardRef, not through props.
  if (hasForwardRef(src)) names.add('ref');
  return names;
}

export function getDefinedClasses(themeCss) {
  const stripped = themeCss.replace(/\/\*[\s\S]*?\*\//g, '');
  const matches = stripped.match(/\.joy-[a-z0-9]+(?:[_-]+[a-z0-9]+)*/g) || [];
  return new Set(matches.map((s) => s.slice(1)));
}

// Drops block comments and line comments. A `//` directly after `:` (as in a
// URL) is kept so string literals like 'https://x' are not truncated.
export function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\'"`])\/\/.*$/gm, '$1');
}

// React.forwardRef(...) or a bare named-import forwardRef(...) / forwardRef<...>(...).
export function hasForwardRef(src) {
  return /\bforwardRef\s*[<(]/.test(stripComments(src));
}

// A JSX spread of the props/rest binding, e.g. {...rest}, {...props}, {...restProps}.
export function hasRestSpread(src) {
  return /\{\s*\.\.\.(?:props|\w*[Rr]est\w*)\s*\}/.test(stripComments(src));
}

export function checkRefForwarding(rootDir = process.cwd()) {
  const failures = [];
  for (const component of REF_FORWARDING) {
    const file = path.resolve(rootDir, `packages/react/src/${component}.tsx`);
    if (!fs.existsSync(file)) {
      failures.push({ component, missing: ['file'] });
      continue;
    }
    const src = fs.readFileSync(file, 'utf8');
    const missing = [];
    if (!hasForwardRef(src)) missing.push('forwardRef');
    if (!hasRestSpread(src)) missing.push('restSpread');
    if (missing.length > 0) failures.push({ component, missing });
  }
  return failures;
}

// Splits a .svelte file into comment-free script text (JS comments stripped) and
// comment-free markup (<script> blocks removed, HTML comments stripped), so a
// `{...rest}` object spread or a string in the script can never satisfy a markup
// check, and a "<!--" string in the script cannot swallow the markup.
// Limitation: a <script> tag written inside an HTML comment is read as a script.
export function splitSvelteSource(src) {
  const scripts = [];
  const rest = src.replace(/<script\b[^>]*>([\s\S]*?)<\/script>/g, (_, body) => {
    scripts.push(body);
    return '';
  });
  return {
    script: stripComments(scripts.join('\n')),
    markup: rest.replace(/<!--[\s\S]*?-->/g, '')
  };
}

// Svelte twin of checkRefForwarding: every listed component must destructure a
// bindable `ref`, spread `{...rest}` and bind the root element to `ref`.
// Failure shape: { component, missing: ['ref' | 'restSpread' | 'bindThis'] }
// (or ['file'] when the component file does not exist).
export function checkSvelteRefRest(rootDir = process.cwd(), names = SVELTE_REF_REST) {
  const failures = [];
  for (const component of names) {
    const file = path.resolve(rootDir, `packages/svelte/src/lib/${component}.svelte`);
    if (!fs.existsSync(file)) {
      failures.push({ component, missing: ['file'] });
      continue;
    }
    const { script, markup } = splitSvelteSource(fs.readFileSync(file, 'utf8'));
    const missing = [];
    // The destructure lives in <script>; the spread and the binding must be on markup.
    if (!/\bref\s*=\s*\$bindable\s*(?:<[^()]*>)?\s*\(\s*null\s*\)/.test(script)) missing.push('ref');
    if (!/\{\s*\.\.\.(?:props|\w*[Rr]est\w*)\s*\}/.test(markup)) missing.push('restSpread');
    if (!/\bbind:this=\{\s*ref\s*\}/.test(markup)) missing.push('bindThis');
    if (missing.length > 0) failures.push({ component, missing });
  }
  return failures;
}

// --- Manifest & Triplet Parity Checking ---

export function isFlutterExported(rootDir = process.cwd(), targetName = 'JoyButton') {
  const entryFile = path.resolve(rootDir, 'packages/flutter/lib/joymify_flutter.dart');
  if (!fs.existsSync(entryFile)) return false;
  const content = fs.readFileSync(entryFile, 'utf8');
  if (content.includes(targetName)) return true;

  // Follow relative exports in joymify_flutter.dart
  const exportMatches = content.matchAll(/export\s+['"]([^'"]+)['"]/g);
  for (const match of exportMatches) {
    const relPath = match[1];
    const resolvedPath = path.resolve(rootDir, 'packages/flutter/lib', relPath);
    if (fs.existsSync(resolvedPath)) {
      const subContent = fs.readFileSync(resolvedPath, 'utf8');
      if (subContent.includes(targetName)) {
        return true;
      }
    }
  }
  return false;
}

export function checkManifests(rootDir = process.cwd(), options = {}) {
  const manifestsDir = path.resolve(rootDir, 'manifests');
  if (!fs.existsSync(manifestsDir)) return [];

  const checks = [];
  const files = fs.readdirSync(manifestsDir).filter((f) => f.endsWith('.json'));

  for (const file of files) {
    const filePath = path.join(manifestsDir, file);
    try {
      const manifest = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      const comp = manifest.component;
      const targets = manifest.targets || {};

      // Check Flutter target
      const flutterSkipped = targets.flutter === false || targets.flutter === 'none';
      if ((options.triplet || options.flutter || options.side === 'flutter') && flutterSkipped) {
        checks.push({ component: comp, check: 'Flutter export (skipped: not targeted)', status: 'PASS' });
      } else if (options.triplet || options.flutter || options.side === 'flutter') {
        const flutterTarget =
          typeof targets.flutter === 'string' && targets.flutter !== 'required'
            ? targets.flutter
            : `Joy${comp}`;

        if (!isFlutterExported(rootDir, flutterTarget)) {
          checks.push({
            component: comp,
            check: `Flutter export (${flutterTarget} in joymify_flutter.dart)`,
            status: 'FAIL'
          });
        } else {
          checks.push({
            component: comp,
            check: `Flutter export (${flutterTarget})`,
            status: 'PASS'
          });
        }
      }

      // Check React target file exists
      if (options.triplet || options.side === 'react') {
        if (targets.react === false || targets.react === 'none') {
          checks.push({
            component: comp,
            check: 'React component (skipped: not targeted)',
            status: 'PASS'
          });
        } else {
          const reactFile = path.resolve(rootDir, `packages/react/src/${comp}.tsx`);
          if (!fs.existsSync(reactFile)) {
            checks.push({
              component: comp,
              check: `React component file exists (${comp}.tsx)`,
              status: 'FAIL'
            });
          } else {
            checks.push({
              component: comp,
              check: `React component (${comp}.tsx)`,
              status: 'PASS'
            });
          }
        }
      }

      // Check Svelte target file exists
      if (options.triplet || options.side === 'svelte') {
        if (targets.svelte === false || targets.svelte === 'none') {
          checks.push({
            component: comp,
            check: 'Svelte component (skipped: not targeted)',
            status: 'PASS'
          });
        } else {
          const svelteFile = path.resolve(rootDir, `packages/svelte/src/lib/${comp}.svelte`);
          if (!fs.existsSync(svelteFile)) {
            checks.push({
              component: comp,
              check: `Svelte component file exists (${comp}.svelte)`,
              status: 'FAIL'
            });
          } else {
            checks.push({
              component: comp,
              check: `Svelte component (${comp}.svelte)`,
              status: 'PASS'
            });
          }
        }
      }
    } catch (e) {
      checks.push({
        component: file,
        check: `Manifest syntax valid JSON (${e.message})`,
        status: 'FAIL'
      });
    }
  }

  return checks;
}

// WAI-ARIA 1.2 / keyboard parity rules (ported from RSI-2026-W49-umi-01 a11y_parity_audit.py).
// Static checks only: presence of ARIA state and preventDefault, not runtime ids or focus rings.

// Known pre-existing defects, keyed component -> framework -> rule -> finding count.
// Cross-framework entries name the drifting attribute (`CROSS_FRAMEWORK_ARIA_PARITY:aria-controls`).
// The count must match exactly: a finding past it fails, and an entry matching fewer findings is stale.
export const LEGACY_ARIA_WAIVERS = {};

const lineAt = (text, pos) => text.slice(0, pos).split('\n').length;
const keepNewlines = (m) => m.replace(/[^\n]/g, '');

// A backtick opens a template literal only in code position; a lone one in markup text (<kbd>`</kbd>) does not.
function opensTemplate(text, i) {
  const prev = text.slice(0, i).trimEnd();
  return /[\w$]/.test(text[i - 1] ?? '') || /(?:[=([{,:?+!&|;]|=>|\$\{|\breturn)$/.test(prev);
}

// Blanks comments, keeping newlines; comment markers inside strings (accept="image/*") are not comments.
function stripAriaComments(text) {
  let out = '';
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      const end = skipQuoted(text, i);
      if (ch === '`' ? opensTemplate(text, i) : !text.slice(i, end).includes('\n')) {
        out += text.slice(i, end);
        i = end;
        continue;
      }
    }
    const [opener, closer] = text.startsWith('<!--', i)
      ? ['<!--', '-->']
      : text.startsWith('/*', i)
        ? ['/*', '*/']
        : text.startsWith('//', i) && (i === 0 || text[i - 1] !== ':')
          ? ['//', '\n']
          : [];
    const close = opener ? text.indexOf(closer, i + opener.length) : -1;
    if (opener === '//') {
      i = close === -1 ? text.length : close;
    } else if (close !== -1) {
      out += keepNewlines(text.slice(i, close + closer.length));
      i = close + closer.length;
    } else {
      out += ch;
      i += 1;
    }
  }
  return out;
}

// Index just past the closing quote of a string opening at `i`, or text.length.
function skipQuoted(text, i) {
  const quote = text[i];
  let j = i + 1;
  while (j < text.length) {
    if (text[j] === '\\') j += 2;
    else if (text[j] === quote) return j + 1;
    else j += 1;
  }
  return text.length;
}

// Balanced-quote, balanced-brace scanner for JSX/Svelte opening tags.
// `skipComparisons` drops a `<` glued to an identifier (`n<limit`, `useState<T>`); markup-only text keeps it.
export function iterAriaTags(text, skipComparisons = true) {
  const cleaned = stripAriaComments(text);
  const tags = [];
  const open = /<([a-zA-Z][a-zA-Z0-9_:-]*)(?=[\s/>])/y;
  let i = 0;
  while (i < cleaned.length) {
    const pos = cleaned.indexOf('<', i);
    if (pos === -1) break;
    open.lastIndex = pos;
    const m = open.exec(cleaned);
    if (!m || (skipComparisons && /[\w$)\]]/.test(cleaned[pos - 1] ?? ''))) {
      i = pos + 1;
      continue;
    }
    const attrStart = pos + m[0].length;
    let j = attrStart;
    let depth = 0;
    while (j < cleaned.length) {
      const ch = cleaned[j];
      if (ch === '"' || ch === "'" || ch === '`') {
        j = skipQuoted(cleaned, j);
        continue;
      }
      if (ch === '{') depth += 1;
      else if (ch === '}') depth = Math.max(0, depth - 1);
      else if (ch === '>' && depth === 0) {
        const attrs = cleaned.slice(attrStart, j).replace(/\/$/, '');
        tags.push({ tag: m[1], attrs, line: lineAt(cleaned, pos) });
        j += 1;
        break;
      }
      j += 1;
    }
    i = j;
  }
  return tags;
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Value of the first matching attribute: quoted text or a balanced `{...}` expression.
export function ariaAttrExpr(attrs, names) {
  for (const name of names) {
    for (const m of attrs.matchAll(new RegExp(`(?<![a-zA-Z0-9_-])${escapeRe(name)}\\s*=\\s*`, 'g'))) {
      const idx = m.index + m[0].length;
      const ch = attrs[idx];
      if (ch === '"' || ch === "'") {
        const end = skipQuoted(attrs, idx);
        if (end <= attrs.length && attrs[end - 1] === ch) return attrs.slice(idx + 1, end - 1);
      } else if (ch === '{') {
        let depth = 1;
        let end = idx + 1;
        while (end < attrs.length) {
          const c = attrs[end];
          if (c === '"' || c === "'" || c === '`') {
            end = skipQuoted(attrs, end);
            continue;
          }
          if (c === '{') depth += 1;
          else if (c === '}' && --depth === 0) return attrs.slice(idx + 1, end);
          end += 1;
        }
      }
    }
  }
  return null;
}

const hasAttr = (attrs, names) => names.some((n) => new RegExp(`\\b${escapeRe(n)}\\s*=`).test(attrs));

// A newline inside a concise arrow body continues it when the line ends or the next one starts with an operator.
function continuesExpr(text, start, k) {
  const before = text.slice(start, k).trimEnd().slice(-1);
  const after = text.slice(k).trimStart()[0] ?? '';
  return /[&|?:+\-*/%=<>.(,[]/.test(before) || /[&|?:+\-*/%=.]/.test(after);
}

// Body of a named function or arrow handler declared in the file ('' if not found).
// A block body is returned with its braces; a concise arrow body is the expression alone.
function namedBody(source, fn) {
  const text = stripAriaComments(source);
  const name = escapeRe(fn);
  for (const pat of [
    new RegExp(`function\\s+${name}\\s*\\([^)]*\\)\\s*(?::[^{]+)?(?=\\{)`),
    new RegExp(
      `(?:const|let)\\s+${name}\\s*=\\s*(?:(?:React\\.)?useCallback\\(\\s*)?(?:async\\s*)?(?:\\([^)]*\\)|[a-zA-Z0-9_$]+)\\s*(?::[^=]+)?=>\\s*`
    )
  ]) {
    const m = pat.exec(text);
    if (!m) continue;
    const start = m.index + m[0].length;
    const concise = text[start] !== '{';
    const [opens, closes] = concise ? ['{([', '})]'] : ['{', '}'];
    let depth = 0;
    for (let k = start; k < text.length; ) {
      const ch = text[k];
      if (ch === '"' || ch === "'" || ch === '`') {
        const end = skipQuoted(text, k);
        // A '…' or "…" string never spans a line: a lone quote (regex /'/, JSX text "don't") is not a string.
        if (ch === '`' || !text.slice(k, end).includes('\n')) {
          k = end;
          continue;
        }
      }
      if (opens.includes(ch)) depth += 1;
      else if (closes.includes(ch)) {
        if (depth === 0) return text.slice(start, k).trim();
        if (--depth === 0 && !concise) return text.slice(start, k + 1);
      } else if (
        concise &&
        depth === 0 &&
        (ch === ';' || ch === ',' || (ch === '\n' && !continuesExpr(text, start, k)))
      ) {
        return text.slice(start, k).trim();
      }
      k += 1;
    }
    if (concise) return text.slice(start).trim();
  }
  return '';
}

const calledBodies = (text, src) => [...src.matchAll(/\b([A-Za-z_$][\w$]*)\s*\(/g)].map((m) => namedBody(text, m[1]));

// An inline handler plus the bodies of the functions it calls; a named handler resolves to its body
// plus the bodies of the functions that body calls (one level, as for an inline handler).
function handlerBody(text, expr) {
  expr = expr.trim();
  if (expr.includes('=>') || expr.includes('function')) return [expr, ...calledBodies(text, expr)].join('\n');
  const name = expr.replace(/[^a-zA-Z0-9_$][\s\S]*$/, '');
  const body = name ? namedBody(text, name) : '';
  return [expr, body, ...calledBodies(text, body)].join('\n');
}

const SPACE_KEY =
  /\.key\s*===?\s*['"] ['"]|\.code\s*===?\s*['"]Space['"]|['"]Spacebar['"]|case\s*['"] ['"]\s*:|\[\s*['"] ['"]\s*,/;
// A static role, or one branch of a conditional role expression.
const hasRole = (roleExpr, role) => new RegExp(`(?:^|['"\\s])${role}(?:['"\\s]|$)`).test(roleExpr);

export function auditAriaComponent(component, framework, file, text) {
  const findings = [];
  const add = (rule, line, detail) => findings.push({ rule, component, framework, file, line, detail });
  const sig = {
    combobox: false,
    ariaControls: false,
    ariaExpanded: false,
    ariaHaspopup: false,
    dialog: false,
    ariaModal: false,
    treeitemFocusable: false,
    firstRoleLine: null
  };
  const readonlyLines = [];
  let dialogTriggerHasState = false;

  // Svelte markup sits outside <script>, so blank the script and scan the rest as pure markup.
  const markup = framework === 'svelte' ? text.replace(/<script\b[\s\S]*?<\/script>/g, keepNewlines) : text;
  const tags = [...iterAriaTags(markup, framework !== 'svelte')];
  const hasActiveDescendant = tags.some(({ attrs }) => hasAttr(attrs, ['aria-activedescendant']));
  for (const { tag, attrs, line } of tags) {
    const roleExpr = (ariaAttrExpr(attrs, ['role']) || '').trim();
    const role = roleExpr.replace(/^['"]+|['"]+$/g, '');
    const expanded = hasAttr(attrs, ['aria-expanded']);
    const controls = hasAttr(attrs, ['aria-controls']);
    const haspopup = hasAttr(attrs, ['aria-haspopup']);

    if (
      sig.firstRoleLine === null &&
      (['combobox', 'button', 'dialog', 'alertdialog', 'tree', 'listbox', 'menu'].includes(role) ||
        expanded ||
        haspopup ||
        controls)
    ) {
      sig.firstRoleLine = line;
    }
    sig.ariaControls ||= controls;
    sig.ariaExpanded ||= expanded;
    sig.ariaHaspopup ||= haspopup;
    sig.ariaModal ||= hasAttr(attrs, ['aria-modal']);

    if (hasRole(roleExpr, 'combobox')) {
      sig.combobox = true;
      sig.firstRoleLine = line;
      const missing = [
        ['aria-expanded', expanded],
        ['aria-controls', controls]
      ]
        .filter(([, ok]) => !ok)
        .map(([a]) => a);
      if (missing.length) {
        add('ARIA_COMBOBOX_CONTROLS', line, `role="combobox" is missing ARIA 1.2 attribute(s): ${missing.join(', ')}`);
      }
    }

    if (role.includes('dialog')) sig.dialog = true;

    if (tag === 'input' && /(?<![\w-])(?:readOnly|readonly)\b/.test(attrs)) {
      readonlyLines.push(line);
      if (expanded && haspopup) dialogTriggerHasState = true;
    }

    if (hasRole(roleExpr, 'treeitem')) {
      if (hasAttr(attrs, ['tabindex', 'tabIndex']) || hasActiveDescendant) sig.treeitemFocusable = true;
      else add('ARIA_TREEITEM_FOCUS_BINDING', line, 'role="treeitem" has neither tabIndex nor container aria-activedescendant');
    }

    if (!['button', 'input', 'a', 'select', 'textarea'].includes(tag) && /button|checkbox/.test(role)) {
      const keyExpr = ariaAttrExpr(attrs, ['onkeydown', 'onKeyDown']);
      if (keyExpr) {
        const body = handlerBody(text, keyExpr);
        if (SPACE_KEY.test(body) && !body.includes('preventDefault')) {
          add('KEYBOARD_SPACE_PREVENT_DEFAULT', line, `<${tag}> with role ${roleExpr} handles Space without preventDefault()`);
        }
      }
    }
  }

  if (
    sig.dialog &&
    sig.ariaModal &&
    readonlyLines.length &&
    !dialogTriggerHasState &&
    !sig.combobox &&
    !(sig.ariaExpanded && sig.ariaHaspopup)
  ) {
    add(
      'ARIA_DIALOG_TRIGGER_STATE',
      readonlyLines[0],
      'readonly trigger for a modal role="dialog" popup lacks aria-expanded and/or aria-haspopup="dialog"'
    );
  }

  sig.firstRoleLine ??= 1;
  return { findings, sig };
}

const PARITY_KEYS = [
  ['combobox', 'combobox', 'role="combobox"'],
  ['ariaControls', 'aria-controls', 'aria-controls'],
  ['ariaExpanded', 'aria-expanded', 'aria-expanded'],
  ['ariaModal', 'aria-modal', 'aria-modal'],
  ['treeitemFocusable', 'treeitem-focus', 'keyboard-focusable role="treeitem"']
];

export function auditAriaPair(component, sFile, sText, rFile, rText) {
  const s = auditAriaComponent(component, 'svelte', sFile, sText);
  const r = auditAriaComponent(component, 'react', rFile, rText);
  const findings = [...s.findings, ...r.findings];
  for (const [key, attr, label] of PARITY_KEYS) {
    if (s.sig[key] === r.sig[key]) continue;
    const [missing, present] = s.sig[key] ? [r, 'svelte'] : [s, 'react'];
    const framework = present === 'svelte' ? 'react' : 'svelte';
    findings.push({
      rule: 'CROSS_FRAMEWORK_ARIA_PARITY',
      attr,
      component,
      framework,
      file: framework === 'react' ? rFile : sFile,
      line: missing.sig.firstRoleLine,
      detail: `${present} declares ${label}, but the ${framework} twin omits it`
    });
  }
  return findings;
}

// Runs the ARIA rules over the twins and applies the waivers.
// Returns unwaived `findings`, `waived` findings, and `stale` waiver entries.
export function checkAria(rootDir = process.cwd(), options = {}) {
  const { side = null, components = COMPONENTS } = options;
  const waivers = options.noWaivers ? {} : (options.waivers ?? LEGACY_ARIA_WAIVERS);
  const all = [];
  for (const comp of components) {
    const sRel = `packages/svelte/src/lib/${comp}.svelte`;
    const rRel = `packages/react/src/${comp}.tsx`;
    const read = (rel) => {
      const abs = path.resolve(rootDir, rel);
      return fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : null;
    };
    const sText = side === 'react' ? null : read(sRel);
    const rText = side === 'svelte' ? null : read(rRel);
    if (sText !== null && rText !== null) all.push(...auditAriaPair(comp, sRel, sText, rRel, rText));
    else if (sText !== null) all.push(...auditAriaComponent(comp, 'svelte', sRel, sText).findings);
    else if (rText !== null) all.push(...auditAriaComponent(comp, 'react', rRel, rText).findings);
  }

  const inScope = (fw) => !side || side === fw;
  const used = new Map();
  const findings = [];
  const waived = [];
  for (const f of all.filter((f) => inScope(f.framework))) {
    const rule = f.attr ? `${f.rule}:${f.attr}` : f.rule;
    const key = `${f.component}|${f.framework}|${rule}`;
    const allowed = waivers[f.component]?.[f.framework]?.[rule] ?? 0;
    const n = used.get(key) ?? 0;
    if (n < allowed) {
      used.set(key, n + 1);
      waived.push(f);
    } else findings.push(f);
  }

  const stale = [];
  for (const [component, byFw] of Object.entries(waivers)) {
    if (!components.includes(component)) {
      if (!COMPONENTS.includes(component)) {
        throw new Error(`LEGACY_ARIA_WAIVERS names "${component}", which is not in COMPONENTS: fix the name or remove the entry`);
      }
      continue;
    }
    for (const [framework, byRule] of Object.entries(byFw)) {
      if (!inScope(framework)) continue;
      for (const [rule, count] of Object.entries(byRule)) {
        // Lane mode reads one twin only, so the cross-framework rule never runs there.
        if (side && rule.startsWith('CROSS_FRAMEWORK_ARIA_PARITY')) continue;
        const matched = used.get(`${component}|${framework}|${rule}`) ?? 0;
        if (matched < count) stale.push({ component, framework, rule, count, matched });
      }
    }
  }
  return { findings, waived, stale };
}

export function runParityCheck(options = {}) {
  const rootDir = options.rootDir || process.cwd();
  const themeCssPath = path.resolve(rootDir, 'packages/tokens/dist/theme.css');
  const themeCss = fs.readFileSync(themeCssPath, 'utf8');
  const defined = getDefinedClasses(themeCss);

  const side = options.side || null; // 'svelte' | 'react' | 'flutter' | null (twin mode)
  if (side && !['svelte', 'react', 'flutter'].includes(side)) {
    throw new Error(`unknown --side "${side}" (expected svelte, react or flutter)`);
  }
  const triplet = Boolean(options.triplet);
  const flutter = Boolean(options.flutter || side === 'flutter');
  const results = {};
  const checks = []; // structural checks: { component, check, status }
  let totalViolations = 0;

  if (side !== 'flutter') {
    for (const comp of COMPONENTS) {
      const svelteFile = path.resolve(rootDir, `packages/svelte/src/lib/${comp}.svelte`);
      const reactFile = path.resolve(rootDir, `packages/react/src/${comp}.tsx`);

      const absent = [];
      if (side !== 'react' && !fs.existsSync(svelteFile)) absent.push('svelte');
      if (side !== 'svelte' && !fs.existsSync(reactFile)) absent.push('react');
      if (absent.length > 0) {
        for (const which of absent) {
          checks.push({ component: comp, check: `${which} file exists`, status: 'FAIL' });
          totalViolations += 1;
        }
        continue;
      }

      // In lane mode only the checked side must exist; the other side may be absent.
      const readIfPresent = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '');
      const svelteSrc = readIfPresent(svelteFile);
      const reactSrc = readIfPresent(reactFile);

      const sClasses = classes(svelteSrc);
      const rClasses = classes(reactSrc);

      const sProps = svelteProps(svelteSrc);
      const rProps = reactProps(comp, reactSrc);
      const rPropsExplicit = reactPropsExplicit(comp, reactSrc);
      const sHandlerCasing = handlerCasingViolations('svelte', svelteRawProps(svelteSrc));
      const rHandlerCasing = handlerCasingViolations('react', reactRawProps(comp, reactSrc));

      const contractProps = (CONTRACT[comp] || []).map(normaliseProp);
      // A structural hook is exempt from the theme.css rule only while both twins carry it.
      const isUndefined = (c, other) =>
        needsThemeRule(c) && !defined.has(c) && !(STRUCTURAL_CLASSES.has(c) && other.has(c));

      if (side === 'svelte') {
        const undefinedClasses = [...sClasses].filter((c) => isUndefined(c, rClasses)).sort();
        const missingContractProps = contractProps.filter((p) => !sProps.has(p)).sort();
        const violationsCount = undefinedClasses.length + missingContractProps.length + sHandlerCasing.length;
        totalViolations += violationsCount;
        results[comp] = {
          undefinedClasses,
          missingContractProps,
          handlerCasing: sHandlerCasing,
          hasViolations: violationsCount > 0
        };
      } else if (side === 'react') {
        const undefinedClasses = [...rClasses].filter((c) => isUndefined(c, sClasses)).sort();
        const missingContractProps = contractProps.filter((p) => !rProps.has(p)).sort();
        const violationsCount = undefinedClasses.length + missingContractProps.length + rHandlerCasing.length;
        totalViolations += violationsCount;
        results[comp] = {
          undefinedClasses,
          missingContractProps,
          handlerCasing: rHandlerCasing,
          hasViolations: violationsCount > 0
        };
      } else {
        const sUndefined = [...sClasses].filter((c) => isUndefined(c, rClasses)).sort();
        const rUndefined = [...rClasses].filter((c) => isUndefined(c, sClasses)).sort();
        const sMissing = contractProps.filter((p) => !sProps.has(p)).sort();
        const rMissing = contractProps.filter((p) => !rProps.has(p)).sort();
        const classesOnlySvelte = [...sClasses].filter((c) => !rClasses.has(c)).sort();
        const classesOnlyReact = [...rClasses].filter((c) => !sClasses.has(c)).sort();
        const propsOnlySvelte = [...sProps].filter((p) => !rProps.has(p)).sort();
        const propsOnlyReact = [...rProps]
          .filter((p) => !sProps.has(p))
          // `className` is never exempt: a React twin that takes it needs a Svelte `class` prop.
          .filter((p) => !HTML_INHERITED_NORMALISED.has(p) || rPropsExplicit.has(p) || p === 'className')
          .sort();

        const violationsCount =
          sUndefined.length +
          rUndefined.length +
          sMissing.length +
          rMissing.length +
          classesOnlySvelte.length +
          classesOnlyReact.length +
          propsOnlySvelte.length +
          propsOnlyReact.length +
          sHandlerCasing.length +
          rHandlerCasing.length;

        totalViolations += violationsCount;

        results[comp] = {
          undefinedClasses: { svelte: sUndefined, react: rUndefined },
          missingContractProps: { svelte: sMissing, react: rMissing },
          classesOnlyInSvelte: classesOnlySvelte,
          classesOnlyInReact: classesOnlyReact,
          propsOnlyInSvelte: propsOnlySvelte,
          propsOnlyInReact: propsOnlyReact,
          handlerCasing: { svelte: sHandlerCasing, react: rHandlerCasing },
          hasViolations: violationsCount > 0
        };
      }
    }

    if (side !== 'svelte') {
      for (const { component, missing } of checkRefForwarding(rootDir)) {
        // A missing React file is already reported once by the file-exists check above.
        if (missing.includes('file')) continue;
        checks.push({ component, check: `ref forwarding (${missing.join(', ')})`, status: 'FAIL' });
        totalViolations += 1;
      }
    }

    if (side !== 'react') {
      for (const { component, missing } of checkSvelteRefRest(rootDir)) {
        // A missing Svelte file of a COMPONENTS entry is already reported by the file-exists check above.
        if (missing.includes('file') && COMPONENTS.includes(component)) continue;
        checks.push({ component, check: `Svelte ref/rest (${missing.join(', ')})`, status: 'FAIL' });
        totalViolations += 1;
      }
    }
  }

  let aria = { findings: [], waived: [], stale: [] };
  if (side !== 'flutter') {
    aria = checkAria(rootDir, { side, noWaivers: options.noWaivers, waivers: options.ariaWaivers });
    for (const f of aria.findings) {
      checks.push({
        component: f.component,
        check: `${f.rule} (${f.framework}) ${f.file}:${f.line}: ${f.detail}`,
        status: 'FAIL'
      });
    }
    for (const w of aria.stale) {
      checks.push({
        component: w.component,
        check: `stale LEGACY_ARIA_WAIVERS entry (${w.framework}, ${w.rule}) waives ${w.count} but matches ${w.matched}: lower or remove it`,
        status: 'FAIL'
      });
    }
    totalViolations += aria.findings.length + aria.stale.length;
  }

  if (triplet || flutter) {
    const manifestChecks = checkManifests(rootDir, { triplet, flutter, side });
    for (const c of manifestChecks) {
      checks.push(c);
      if (c.status === 'FAIL') {
        totalViolations += 1;
      }
    }
  }

  return {
    side: side || (triplet ? 'triplet' : 'twin'),
    passed: totalViolations === 0,
    totalViolations,
    results,
    checks,
    aria
  };
}

export function formatMarkdownTable(checkResult) {
  const { side, results, passed, totalViolations, checks = [], aria } = checkResult;
  const rows = [];

  if (side === 'flutter') {
    rows.push('### Parity Check (Flutter)');
    rows.push('');
  } else if (side === 'svelte' || side === 'react') {
    rows.push(`### Parity Check (${side})`);
    rows.push('');
    rows.push('| Component | Classes without theme.css rule | CONTRACT props not implemented | Handler casing |');
    rows.push('| :--- | :--- | :--- | :--- |');
    for (const [comp, data] of Object.entries(results)) {
      if (!data.hasViolations) continue;
      const undef = data.undefinedClasses.length > 0 ? data.undefinedClasses.join(', ') : '-';
      const missing = data.missingContractProps.length > 0 ? data.missingContractProps.join(', ') : '-';
      const casing = data.handlerCasing.length > 0 ? data.handlerCasing.join(', ') : '-';
      rows.push(`| ${comp} | ${undef} | ${missing} | ${casing} |`);
    }
  } else if (side === 'triplet') {
    rows.push('### Parity Check (Triplet Mode: Svelte vs React vs Flutter)');
    rows.push('');
    rows.push(
      '| Component | Undefined Classes (S / R) | Missing CONTRACT Props (S / R) | Classes Diff (S only / R only) | Props Diff (S only / R only) | Handler Casing (S / R) |'
    );
    rows.push('| :--- | :--- | :--- | :--- | :--- | :--- |');
    for (const [comp, data] of Object.entries(results)) {
      if (!data.hasViolations) continue;
      const undef = `S: [${data.undefinedClasses.svelte.join(', ') || '-'}]<br>R: [${data.undefinedClasses.react.join(', ') || '-'}]`;
      const missing = `S: [${data.missingContractProps.svelte.join(', ') || '-'}]<br>R: [${data.missingContractProps.react.join(', ') || '-'}]`;
      const diffClass = `S: [${data.classesOnlyInSvelte.join(', ') || '-'}]<br>R: [${data.classesOnlyInReact.join(', ') || '-'}]`;
      const diffProp = `S: [${data.propsOnlyInSvelte.join(', ') || '-'}]<br>R: [${data.propsOnlyInReact.join(', ') || '-'}]`;
      const casing = `S: [${data.handlerCasing.svelte.join(', ') || '-'}]<br>R: [${data.handlerCasing.react.join(', ') || '-'}]`;
      rows.push(`| ${comp} | ${undef} | ${missing} | ${diffClass} | ${diffProp} | ${casing} |`);
    }
  } else {
    rows.push('### Parity Check (Twin Mode: Svelte vs React)');
    rows.push('');
    rows.push(
      '| Component | Undefined Classes (S / R) | Missing CONTRACT Props (S / R) | Classes Diff (S only / R only) | Props Diff (S only / R only) | Handler Casing (S / R) |'
    );
    rows.push('| :--- | :--- | :--- | :--- | :--- | :--- |');
    for (const [comp, data] of Object.entries(results)) {
      if (!data.hasViolations) continue;
      const undef = `S: [${data.undefinedClasses.svelte.join(', ') || '-'}]<br>R: [${data.undefinedClasses.react.join(', ') || '-'}]`;
      const missing = `S: [${data.missingContractProps.svelte.join(', ') || '-'}]<br>R: [${data.missingContractProps.react.join(', ') || '-'}]`;
      const diffClass = `S: [${data.classesOnlyInSvelte.join(', ') || '-'}]<br>R: [${data.classesOnlyInReact.join(', ') || '-'}]`;
      const diffProp = `S: [${data.propsOnlyInSvelte.join(', ') || '-'}]<br>R: [${data.propsOnlyInReact.join(', ') || '-'}]`;
      const casing = `S: [${data.handlerCasing.svelte.join(', ') || '-'}]<br>R: [${data.handlerCasing.react.join(', ') || '-'}]`;
      rows.push(`| ${comp} | ${undef} | ${missing} | ${diffClass} | ${diffProp} | ${casing} |`);
    }
  }

  if (checks.length > 0) {
    rows.push('');
    rows.push('| Component | Check | Status |');
    rows.push('| :--- | :--- | :--- |');
    for (const { component, check, status } of checks) {
      rows.push(`| ${component} | ${check} | ${status} |`);
    }
  }

  if (aria?.waived.length) {
    rows.push('');
    rows.push(`ARIA findings waived by LEGACY_ARIA_WAIVERS: ${aria.waived.length}`);
  }

  rows.push('');
  if (passed) {
    rows.push(`**Status:** PASSED (0 violations)`);
  } else {
    rows.push(`**Status:** FAILED (${totalViolations} violations found)`);
  }

  return rows.join('\n');
}

// CLI runner
const isDirectRun =
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isDirectRun) {
  const args = process.argv.slice(2);
  let side = null;
  let triplet = false;
  let flutter = false;
  let jsonOutput = false;
  let noWaivers = false;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--side' && args[i + 1]) {
      side = args[++i];
    } else if (args[i].startsWith('--side=')) {
      side = args[i].slice('--side='.length);
    } else if (args[i] === '--triplet') {
      triplet = true;
    } else if (args[i] === '--flutter') {
      flutter = true;
    } else if (args[i] === '--json') {
      jsonOutput = true;
    } else if (args[i] === '--no-waivers') {
      noWaivers = true;
    }
  }

  const result = runParityCheck({ side, triplet, flutter, noWaivers });

  if (jsonOutput) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(formatMarkdownTable(result));
  }

  process.exit(result.passed ? 0 : 1);
}

