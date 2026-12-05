import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { resolveRef } from '../build.js';
import { contrastRatio } from '../scripts/color.mjs';

const dist = (file) => fs.readFileSync(path.resolve('dist', file), 'utf8');
const tokens = JSON.parse(fs.readFileSync(path.resolve('src/tokens.json'), 'utf8'));
const blockRe = /([^{}]+)\{([^{}]*--joy-select-chevron-svg:[^{}]*)\}/g;

function chevronBlocks(css) {
  return [...css.matchAll(blockRe)].map(([, selector, body]) => {
    const get = (name) => body.match(new RegExp(`--joy-${name}:\\s*(#[0-9a-fA-F]{6})`))?.[1];
    const stroke = body.match(/--joy-select-chevron-svg:[^;]*stroke='%23([0-9a-fA-F]{6})'/)?.[1];
    return {
      selector: selector.trim(),
      stroke: `#${stroke}`,
      muted: get('text-muted'),
      secondary: get('text-secondary'),
      surface: get('surface-card')
    };
  });
}

test('every theme block defines the chevron colour from a 3:1 text token', () => {
  const blocks = [...chevronBlocks(dist('theme.css')), ...chevronBlocks(dist('genres.css'))];
  assert.ok(blocks.length > 20);
  for (const b of blocks) {
    const expected = contrastRatio(b.muted, b.surface) >= 3 ? b.muted : b.secondary;
    assert.equal(b.stroke, expected, b.selector);
    assert.ok(contrastRatio(b.stroke, b.surface) >= 3, `${b.selector} chevron below 3:1`);
  }
});

test('light and dark roots resolve chevron from semantic tokens', () => {
  const css = dist('theme.css');
  const light = chevronBlocks(css).find((b) => b.selector === ':root');
  const dark = chevronBlocks(css).find((b) => b.selector === '[data-theme="dark"]');
  assert.equal(light.stroke, resolveRef(tokens.semantic.light.text.muted.value, tokens));
  assert.equal(dark.stroke, resolveRef(tokens.semantic.dark.text.muted.value, tokens));
});

test('native select rule uses the chevron variable, not currentColor', () => {
  const css = dist('theme.css');
  const rule = css.match(/select\.joy-select,\s*\.joy-select select,\s*select\.joy-select__input\s*\{[^}]*\}/)[0];
  assert.match(rule, /background-image: var\(--joy-select-chevron-svg\);/);
  assert.doesNotMatch(rule, /currentColor/);
});
