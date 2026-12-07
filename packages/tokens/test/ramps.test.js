import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { relativeLuminance, contrastRatio, hexToRgb } from '../scripts/color.mjs';
import { generateAllTokens } from '../scripts/ramps.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('hexToRgb handles 3, 4, 6, and 8-digit hex formats', () => {
  assert.deepStrictEqual(hexToRgb('#fff'), [255, 255, 255]);
  assert.deepStrictEqual(hexToRgb('#14253e'), [20, 37, 62]);
  assert.deepStrictEqual(hexToRgb('#ffff'), [255, 255, 255]);
  assert.deepStrictEqual(hexToRgb('#14253eff'), [20, 37, 62]);
});

test('primitive ramps in tokens.json maintain exact anchors and strictly decreasing luminance', () => {
  const tokensPath = path.resolve(__dirname, '../src/tokens.json');
  const tokens = JSON.parse(fs.readFileSync(tokensPath, 'utf8'));

  // Anchor invariants
  assert.strictEqual(tokens.color.navy['500'].value, '#14253e', 'navy-500 anchor invariant must hold');
  assert.strictEqual(tokens.color.gold['400'].value, '#c49a3a', 'gold-400 anchor invariant must hold');
  assert.strictEqual(tokens.color.ink['500'].value, '#1f1c13', 'ink-500 anchor invariant must hold');
  assert.strictEqual(tokens.color.cream['100'].value, '#f8f3e8', 'cream-100 anchor invariant must hold');

  // Ramps with 50-950 scale
  const standardRamps = ['navy', 'gold', 'ink', 'neutral'];
  for (const rampName of standardRamps) {
    const ramp = tokens.color[rampName];
    assert.ok(ramp, `Ramp ${rampName} must exist`);
    let prevY = Infinity;
    for (const [step, token] of Object.entries(ramp)) {
      const y = relativeLuminance(token.value);
      assert.ok(
        y < prevY,
        `Ramp ${rampName} step ${step} (${token.value}, Y=${y}) must have strictly lower luminance than previous (prev Y=${prevY})`
      );
      prevY = y;
    }
  }

  // Cream ramp (50-300)
  let prevCreamY = Infinity;
  for (const [step, token] of Object.entries(tokens.color.cream)) {
    const y = relativeLuminance(token.value);
    assert.ok(
      y < prevCreamY,
      `Cream step ${step} (${token.value}, Y=${y}) must have strictly lower luminance than previous (prev Y=${prevCreamY})`
    );
    prevCreamY = y;
  }

  // Clay ramp (50-600)
  let prevClayY = Infinity;
  for (const [step, token] of Object.entries(tokens.color.clay)) {
    const y = relativeLuminance(token.value);
    assert.ok(
      y < prevClayY,
      `Clay step ${step} (${token.value}, Y=${y}) must have strictly lower luminance than previous (prev Y=${prevClayY})`
    );
    prevClayY = y;
  }

  // Status ramps (100-900)
  for (const statusName of ['success', 'warning', 'danger', 'info']) {
    const ramp = tokens.color.status[statusName];
    assert.ok(ramp, `Status ramp ${statusName} must exist`);
    let prevStatusY = Infinity;
    for (const [step, token] of Object.entries(ramp)) {
      const y = relativeLuminance(token.value);
      assert.ok(
        y < prevStatusY,
        `Status ${statusName} step ${step} (${token.value}, Y=${y}) must have strictly lower luminance than previous (prev Y=${prevStatusY})`
      );
      prevStatusY = y;
    }
  }
});

test('F-108 YojiRig body ramps: 500 is the exact launch hex, 300 lighter and 700 darker', () => {
  const tokens = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/tokens.json'), 'utf8'));
  const anchors = { honey: '#f5b82e', cobalt: '#2563eb', violet: '#9333ea', lime: '#84cc16', coral: '#f97316' };
  for (const [name, hex] of Object.entries(anchors)) {
    const ramp = tokens.color[name];
    assert.deepStrictEqual(Object.keys(ramp), ['300', '500', '700'], `${name} has exactly 300/500/700`);
    assert.strictEqual(ramp['500'].value, hex, `${name}-500 anchor`);
    assert.ok(relativeLuminance(ramp['300'].value) > relativeLuminance(hex), `${name}-300 is lighter`);
    assert.ok(relativeLuminance(ramp['700'].value) < relativeLuminance(hex), `${name}-700 is darker`);
  }
});

// F-119 keys are hand-authored hex in tokens.json (user guardrail: no ramps.mjs edits); everything else stays generated.
// shortcut: re-running ramps.mjs drops these keys, port them into ramps.mjs when the guardrail lifts.
const handAuthored = (t) => {
  const c = structuredClone(t);
  for (const mode of ['light', 'dark']) {
    delete c.semantic[mode]['border-alpha'];
    delete c.semantic[mode].fin;
  }
  delete c['fin-colorblind'];
  delete c.preset.linear;
  return c;
};

test('src/tokens.json equals the generator output (it is GENERATED: edit scripts/ramps.mjs, never the JSON)', () => {
  const committed = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/tokens.json'), 'utf8'));
  for (const mode of ['light', 'dark']) {
    assert.ok(committed.semantic[mode]['border-alpha'] && committed.semantic[mode].fin, `F-119 ${mode} groups present`);
  }
  assert.ok(committed['fin-colorblind'] && committed.preset.linear, 'F-119 fin-colorblind and preset.linear present');
  assert.deepStrictEqual(handAuthored(committed), generateAllTokens(), 'run `node packages/tokens/scripts/ramps.mjs` and commit the result; hand edits and generator drift both fail here');
});

test('F-038 D2b: generator defines the dark hairline and status fills (survive regeneration)', () => {
  const dark = generateAllTokens().semantic.dark;
  assert.strictEqual(dark.border.subtle.value, '#22324b');
  assert.deepStrictEqual(
    ['success', 'warning', 'danger', 'info'].map((s) => dark.status[`${s}-bg`].value),
    ['#0d2d0f', '#3a1e00', '#470d0e', '#0b2741']
  );
  // Same values reach the shipped CSS.
  const css = fs.readFileSync(path.resolve(__dirname, '../dist/theme.css'), 'utf8');
  for (const hex of ['#22324b', '#0d2d0f', '#3a1e00', '#470d0e', '#0b2741']) {
    assert.ok(css.includes(hex), `dist/theme.css contains ${hex}`);
  }
});
