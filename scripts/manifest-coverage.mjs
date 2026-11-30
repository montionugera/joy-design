#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { HTML_INHERITED, classes, isFlutterExported, normaliseProp, reactProps, svelteProps } from './parity-check.mjs';

const ROOT = process.cwd();

export const kebab = (name) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .toLowerCase();

export function inventory(root = ROOT) {
  const svelteIndex = fs.readFileSync(path.join(root, 'packages/svelte/src/lib/index.ts'), 'utf8');
  const reactIndex = fs.readFileSync(path.join(root, 'packages/react/src/index.ts'), 'utf8');
  const svelte = new Set(
    [...svelteIndex.matchAll(/export\s*\{\s*default as (\w+)[^}]*\}\s*from\s*'\.\/\w+\.svelte'/g)].map((m) => m[1])
  );
  const react = new Set(
    [...reactIndex.matchAll(/export\s*\{([^}]*)\}\s*from\s*'\.\/\w+\.js'/g)].flatMap((m) => {
      const names = m[1].split(',').map((s) => s.trim());
      return names.filter((n) => /^[A-Z][A-Za-z0-9]*$/.test(n) && names.includes(`type ${n}Props`));
    })
  );
  return { svelte, react, all: [...new Set([...svelte, ...react])].sort() };
}

const NATIVE_ROLE = {
  button: /<button\b/,
  link: /<a\b/,
  textbox: /<input\b|<textarea\b/,
  searchbox: /type="search"/,
  checkbox: /type="checkbox"/,
  radio: /type="radio"/,
  slider: /type="range"/,
  spinbutton: /type="number"/,
  img: /<img\b/,
  table: /<table\b/,
  list: /<ul\b|<ol\b/,
  listitem: /<li\b/,
  navigation: /<nav\b/,
  separator: /<hr\b/,
  dialog: /<dialog\b/,
  heading: /<h[1-6]\b|<svelte:element\b/,
  progressbar: /<progress\b/,
  meter: /<meter\b/,
  group: /<fieldset\b|<details\b/,
  form: /<form\b/,
  article: /<article\b/,
  region: /<section\b[^>]*aria-label/,
  contentinfo: /<footer\b/,
  banner: /<header\b/,
  figure: /<figure\b/,
  combobox: /<select\b/,
  listbox: /<select\b/,
  code: /<code\b/,
  status: /<output\b/,
  complementary: /<aside\b/
};

export function roleImplemented(role, src) {
  const lit = new RegExp(`role=["']${role}["']`);
  const dynamic = /role=\{/.test(src) && new RegExp(`['"\`]${role}['"\`]`).test(src);
  return lit.test(src) || dynamic || Boolean(NATIVE_ROLE[role]?.test(src));
}

const HTML_INHERITED_SET = new Set(HTML_INHERITED.map(normaliseProp));
const SVELTE_EXTENDS_HTML = /interface Props\b[^{]*extends[^{]*HTML/;

function svelteAccepts(src) {
  const own = svelteProps(src);
  const inherits = SVELTE_EXTENDS_HTML.test(src);
  return (name) => own.has(normaliseProp(name)) || (inherits && HTML_INHERITED_SET.has(normaliseProp(name)));
}

function reactAccepts(name, src) {
  const own = reactProps(name, src);
  return (prop) => own.has(normaliseProp(prop));
}

export function definedTokens(themeCss) {
  return new Set([...themeCss.matchAll(/(--joy-[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
}

const LITERAL = /^(true|false|-?\d+(?:\.\d+)?|'[^']*'|"[^"]*")$/;

export function svelteDefaults(src) {
  const m = src.match(/let\s*\{([\s\S]*?)\}\s*(?::\s*\w+)?\s*=\s*\$props\(\)/);
  const out = new Map();
  for (const part of (m ? m[1] : '').split(/,\s*\n/)) {
    const d = part.trim().match(/^(\w+)\s*=\s*(.+?),?$/);
    if (!d || !LITERAL.test(d[2].trim())) continue;
    const v = d[2].trim();
    out.set(d[1], /^['"]/.test(v) ? v.slice(1, -1) : JSON.parse(v));
  }
  return out;
}

export function cssRules(css) {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((r) => ({ selector: r[1], body: r[2] }));
}

export function tokensBound(src, rules) {
  const found = [...classes(src)];
  const own = found.filter((c) => !c.startsWith('--') && !c.endsWith('*'));
  const prefixes = found.filter((c) => c.endsWith('*')).map((c) => c.slice(0, -1));
  const hit = (sel) =>
    own.some((c) => new RegExp(`\\.${c}(?![\\w-])`).test(sel)) || prefixes.some((p) => sel.includes(`.${p}`));
  const text = rules
    .filter((r) => hit(r.selector))
    .map((r) => r.body)
    .concat(src)
    .join('\n');
  return new Set([...text.matchAll(/var\((--joy-[a-z0-9-]+)/g)].map((t) => t[1]));
}

export function validateContractShape(contract) {
  const errs = [];
  const isStr = (v) => typeof v === 'string' && v.length > 0;
  if (!isStr(contract.component)) errs.push('component must be a non-empty string');
  if (!isStr(contract.version)) errs.push('version must be a non-empty string');
  if (!Array.isArray(contract.scenarios) || contract.scenarios.length === 0) errs.push('scenarios must be non-empty');
  for (const s of contract.scenarios || []) {
    for (const k of ['id', 'description']) if (!isStr(s[k])) errs.push(`scenario.${k} missing`);
    if (typeof s.props !== 'object' || s.props === null || Array.isArray(s.props))
      errs.push(`${s.id}: props must be an object`);
    if (!Array.isArray(s.actions) || s.actions.some((a) => !isStr(a?.type)))
      errs.push(`${s.id}: actions[].type required`);
    if (typeof s.expect !== 'object' || s.expect === null) errs.push(`${s.id}: expect must be an object`);
  }
  const a = contract.a11y;
  if (typeof a !== 'object' || a === null) errs.push('a11y block required');
  else {
    if (!(a.role === null || isStr(a.role))) errs.push('a11y.role must be a string or null');
    if (!Array.isArray(a.keyboard) || a.keyboard.some((k) => !isStr(k?.key) || !isStr(k?.action)))
      errs.push('a11y.keyboard must be [{key, action}]');
    if (!Array.isArray(a.aria) || a.aria.some((x) => !isStr(x))) errs.push('a11y.aria must be string[]');
  }
  if (!Array.isArray(contract.tokens) || contract.tokens.some((t) => !/^--joy-[a-z0-9-]+$/.test(t)))
    errs.push('tokens must be a --joy-* list (empty only for layout-only components)');
  return errs;
}

export function auditComponent(name, { svelte, react }, themeTokens, root = ROOT, rules = []) {
  const errs = [];
  const k = kebab(name);
  const manifestPath = path.join(root, 'manifests', `${k}.json`);
  const contractPath = path.join(root, 'packages/contracts/schemas', `${k}.contract.json`);
  if (!fs.existsSync(manifestPath)) return [`missing manifests/${k}.json`];
  if (!fs.existsSync(contractPath)) return [`missing packages/contracts/schemas/${k}.contract.json`];

  const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const c = JSON.parse(fs.readFileSync(contractPath, 'utf8'));
  if (m.component !== name) errs.push(`manifest.component is ${m.component}, expected ${name}`);
  const t = m.targets || {};
  if (svelte.has(name) && t.svelte !== name) errs.push(`targets.svelte must be "${name}"`);
  if (react.has(name) && t.react && ![name, `Joy${name}`].includes(t.react))
    errs.push(`targets.react must be "Joy${name}"`);
  if (svelte.has(name) !== Boolean(t.svelte))
    errs.push(`targets.svelte must be ${svelte.has(name) ? `"${name}"` : 'false'}`);
  if (react.has(name) !== Boolean(t.react))
    errs.push(`targets.react must be ${react.has(name) ? `"Joy${name}"` : 'false'}`);
  if (t.flutter && !isFlutterExported(root, t.flutter))
    errs.push(`targets.flutter ${t.flutter} is not exported by joymify_flutter.dart`);
  if (typeof m.props !== 'object' || m.props === null) errs.push('manifest.props must be an object');

  const sSrc = svelte.has(name)
    ? fs.readFileSync(path.join(root, `packages/svelte/src/lib/${name}.svelte`), 'utf8')
    : null;
  const rFile = path.join(root, `packages/react/src/${name}.tsx`);
  const rSrc = react.has(name) && fs.existsSync(rFile) ? fs.readFileSync(rFile, 'utf8') : null;
  const sOk = sSrc && svelteAccepts(sSrc);
  const rOk = rSrc && reactAccepts(name, rSrc);
  const checkProp = (prop, where) => {
    if (sOk && !sOk(prop)) errs.push(`${where} "${prop}" is not a Svelte ${name} prop`);
    if (rOk && !rOk(prop)) errs.push(`${where} "${prop}" is not a React ${name} prop`);
  };
  for (const [prop, spec] of Object.entries(m.props || {}))
    if (spec?.only !== 'flutter') checkProp(prop, 'manifest prop');
  const sDefaults = sSrc ? svelteDefaults(sSrc) : new Map();
  for (const [prop, spec] of Object.entries(m.props || {}))
    if (
      spec?.only !== 'flutter' &&
      spec &&
      'default' in spec &&
      sDefaults.has(prop) &&
      sDefaults.get(prop) !== spec.default
    )
      errs.push(
        `manifest prop "${prop}" default ${JSON.stringify(spec.default)} != source ${JSON.stringify(sDefaults.get(prop))}`
      );
  for (const [ev, map] of Object.entries(m.events || {})) {
    if (!map?.react && !map?.svelte && !map?.flutter) errs.push(`event ${ev}: names no framework handler`);
    if (sOk && map.svelte && !sOk(map.svelte)) errs.push(`event ${ev}: "${map.svelte}" is not a Svelte ${name} prop`);
    if (rOk && map.react && !rOk(map.react)) errs.push(`event ${ev}: "${map.react}" is not a React ${name} prop`);
  }
  for (const [slot, map] of Object.entries(m.slots || {})) {
    if (sOk && map.svelte && !sOk(map.svelte)) errs.push(`slot ${slot}: "${map.svelte}" is not a Svelte ${name} prop`);
    if (rOk && map.react && !rOk(map.react)) errs.push(`slot ${slot}: "${map.react}" is not a React ${name} prop`);
  }

  errs.push(...validateContractShape(c).map((e) => `contract: ${e}`));
  if (c.component !== `Joy${name}`) errs.push(`contract.component is ${c.component}, expected Joy${name}`);
  const mProps = new Set(
    Object.entries(m.props || {}).flatMap(([p, spec]) => (typeof spec?.flutter === 'string' ? [p, spec.flutter] : [p]))
  );
  const mEvents = new Set(Object.keys(m.events || {}));
  for (const s of c.scenarios || []) {
    for (const p of Object.keys(s.props || {}))
      if (!mProps.has(p)) errs.push(`scenario ${s.id}: prop "${p}" not in manifest`);
    for (const e of Object.keys(s.expect?.events || {}))
      if (!mEvents.has(e)) errs.push(`scenario ${s.id}: event "${e}" not in manifest`);
  }
  const bound = rules.length ? new Set([...tokensBound(sSrc || '', rules), ...tokensBound(rSrc || '', rules)]) : null;
  for (const tok of c.tokens || []) {
    if (!themeTokens.has(tok)) errs.push(`token ${tok} is not defined in theme.css`);
    else if (bound && !bound.has(tok)) errs.push(`token ${tok} is not used by any ${name} class rule or its source`);
  }
  for (const line of c.a11y?.aria || []) {
    for (const attr of new Set(line.match(/aria-[a-z]+/g) || [])) {
      if (sSrc && !/\(React only\)/.test(line) && !sSrc.includes(attr))
        errs.push(`a11y.aria ${attr} not set in Svelte ${name}`);
      if (rSrc && !/\(Svelte only\)/.test(line) && !rSrc.includes(attr))
        errs.push(`a11y.aria ${attr} not set in React ${name}`);
    }
  }
  const role = c.a11y?.role;
  for (const [side, src] of [
    ['Svelte', sSrc],
    ['React', rSrc]
  ])
    if (role && src && !roleImplemented(role, src))
      errs.push(`a11y.role "${role}" not found in ${side} ${name} source`);
  return errs;
}

export function auditAll(names, root = ROOT) {
  const inv = inventory(root);
  const css = fs.readFileSync(path.join(root, 'packages/tokens/dist/theme.css'), 'utf8');
  const themeTokens = definedTokens(css);
  const rules = cssRules(css);
  const targets = names?.length ? names : inv.all;
  const failures = targets.flatMap((n) => auditComponent(n, inv, themeTokens, root, rules).map((e) => `${n}: ${e}`));
  const has = (rel) => fs.existsSync(path.join(root, rel));
  const covered = inv.all.filter(
    (n) => has(`manifests/${kebab(n)}.json`) && has(`packages/contracts/schemas/${kebab(n)}.contract.json`)
  ).length;
  return { total: inv.all.length, covered, failures };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const { total, covered, failures } = auditAll(process.argv.slice(2));
  console.log(failures.join('\n'));
  console.log(`manifest+contract coverage ${covered}/${total}; ${failures.length} problem(s)`);
  process.exit(failures.length ? 1 : 0);
}
