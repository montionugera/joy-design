// F-115 (WAI-ARIA 1.2): the Svelte side of the six parity-check ARIA defects, checked in a real DOM.
import test from 'node:test';
import assert from 'node:assert';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

GlobalRegistrator.register();
globalThis.__svelteCompile = 'client';
const { registerSvelteHooks } = await import('../helpers/svelte-hooks.js');
registerSvelteHooks();

const { mount, unmount, flushSync, tick } = await import('svelte');
const load = async (name) => (await import(`../../src/lib/${name}.svelte`)).default;
const DateRangePicker = await load('DateRangePicker');
const Tag = await load('Tag');
const Upload = await load('Upload');

window.matchMedia = (query) => ({ matches: query.includes('prefers-reduced-motion') });

function render(Component, props) {
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, { target, props });
  flushSync();
  return {
    target,
    done: () => {
      unmount(app);
      flushSync();
      target.remove();
    }
  };
}

// Returns true when the handler called preventDefault().
const press = async (el, key) => {
  const prevented = !el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  flushSync();
  await tick();
  return prevented;
};

test('svelte DateRangePicker: both inputs announce a dialog popup and its open state', async () => {
  const r = render(DateRangePicker, {});
  const inputs = [...r.target.querySelectorAll('.joy-date-range-picker__input')];
  assert.strictEqual(inputs.length, 2);
  for (const input of inputs) {
    assert.strictEqual(input.getAttribute('aria-haspopup'), 'dialog');
    assert.strictEqual(input.getAttribute('aria-expanded'), 'false');
  }
  await press(inputs[0], 'Enter');
  assert.ok(r.target.querySelector('[role="dialog"][aria-modal="true"]'), 'calendar dialog open');
  for (const input of inputs) assert.strictEqual(input.getAttribute('aria-expanded'), 'true');
  r.done();
});

test('svelte Tag: Space toggles a checkable tag without scrolling the page', async () => {
  const changes = [];
  const r = render(Tag, { checkable: true, checked: false, onchange: (v) => changes.push(v) });
  const tag = r.target.querySelector('[role="checkbox"]');
  assert.strictEqual(await press(tag, ' '), true, 'Space is prevented');
  assert.strictEqual(await press(tag, 'Enter'), true, 'Enter is prevented');
  assert.deepStrictEqual(changes, [true, true]);
  assert.strictEqual(await press(tag, 'a'), false, 'other keys pass through');
  r.done();
});

test('svelte Tag: a non-checkable tag leaves Space alone', async () => {
  const r = render(Tag, {});
  assert.strictEqual(await press(r.target.querySelector('.joy-tag'), ' '), false);
  r.done();
});

test('svelte Upload: Space on the dragger opens the picker without scrolling the page', async () => {
  const r = render(Upload, { dragger: true });
  const dragger = r.target.querySelector('.joy-upload-dragger');
  const fileInput = r.target.querySelector('input[type="file"]');
  let picks = 0;
  fileInput.click = () => (picks += 1);
  assert.strictEqual(await press(dragger, ' '), true, 'Space is prevented');
  assert.strictEqual(await press(dragger, 'Enter'), true, 'Enter is prevented');
  assert.strictEqual(picks, 2);
  assert.strictEqual(await press(dragger, 'a'), false, 'other keys pass through');
  r.done();
});
