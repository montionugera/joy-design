import test from 'node:test';
import assert from 'node:assert/strict';
import {
  auditAll,
  cssRules,
  inventory,
  kebab,
  roleImplemented,
  svelteDefaults,
  tokensBound,
  validateContractShape
} from '../manifest-coverage.mjs';

test('kebab maps component names to manifest file names', () => {
  assert.equal(kebab('Button'), 'button');
  assert.equal(kebab('BarChart'), 'bar-chart');
  assert.equal(kebab('CTASection'), 'cta-section');
  assert.equal(kebab('FAQSection'), 'faq-section');
});

test('inventory reads both public entries', () => {
  const { svelte, react, all } = inventory();
  assert.ok(svelte.has('Button') && react.has('Button'));
  assert.ok(!react.has('JoyChartCore'), 'helpers without a Props type are not components');
  assert.ok(all.length >= 100, `expected >= 100 components, got ${all.length}`);
});

test('validateContractShape rejects a contract missing a11y and tokens', () => {
  const errs = validateContractShape({
    component: 'JoyX',
    version: '2.0.0',
    scenarios: [{ id: 'a', description: 'd', props: {}, actions: [], expect: {} }]
  });
  assert.ok(errs.includes('a11y block required'));
  assert.ok(errs.includes('tokens must be a --joy-* list (empty only for layout-only components)'));
});

test('roleImplemented accepts literal, dynamic and native roles and rejects absent ones', () => {
  assert.ok(roleImplemented('switch', '<button role="switch">'));
  assert.ok(roleImplemented('alert', `<div role={tone === 'danger' ? 'alert' : 'status'}>`));
  assert.ok(roleImplemented('button', '<button class="x">'));
  assert.ok(!roleImplemented('tablist', '<div class="tabs">'));
});

test('every exported component has an accurate manifest and behavioral contract', () => {
  const { total, covered, failures } = auditAll();
  assert.deepEqual(failures, [], `coverage ${covered}/${total}\n${failures.join('\n')}`);
});

test('svelteDefaults reads literal defaults from the $props() destructure', () => {
  const src =
    "let {\n  allowClear = true,\n  searchable = 'auto',\n  size = 2,\n  items = [],\n  ...rest\n}: Props = $props();";
  assert.deepEqual(
    [...svelteDefaults(src)],
    [
      ['allowClear', true],
      ['searchable', 'auto'],
      ['size', 2]
    ]
  );
});

test('tokensBound only counts tokens used by the component class rules or its source', () => {
  const rules = cssRules('.joy-flex { gap: 8px; } .joy-card { padding: var(--joy-space-4); }');
  assert.deepEqual([...tokensBound('<div class="joy-flex">', rules)], []);
  assert.deepEqual([...tokensBound('<div class="joy-card">', rules)], ['--joy-space-4']);
});

test('region role needs a labelled section', () => {
  assert.ok(!roleImplemented('region', '<section class="hero">'));
  assert.ok(roleImplemented('region', '<section aria-label="Pricing">'));
});
