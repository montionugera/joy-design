// F-115 (WAI-ARIA 1.2): the six defects found by the parity-check ARIA rules, checked in a real DOM.
import test from 'node:test';
import assert from 'node:assert';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

GlobalRegistrator.register();
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { loadComponent, requireFromHere } = await import('../helpers/load-tsx.js');
const { createElement: h, act } = requireFromHere('react');
const { createRoot } = requireFromHere('react-dom/client');

const { Cascader } = loadComponent('Cascader');
const { TreeSelect } = loadComponent('TreeSelect');
const { TimePicker } = loadComponent('TimePicker');
const { DateRangePicker } = loadComponent('DateRangePicker');
const { Upload } = loadComponent('Upload');

window.matchMedia = (query) => ({ matches: query.includes('prefers-reduced-motion') });

async function render(element) {
  const target = document.createElement('div');
  document.body.append(target);
  const root = createRoot(target);
  await act(async () => root.render(element));
  return {
    target,
    done: async () => {
      await act(async () => root.unmount());
      target.remove();
    }
  };
}

// Returns true when the handler called preventDefault().
const press = async (el, key) => {
  let prevented = false;
  await act(async () => {
    prevented = !el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  });
  return prevented;
};
const click = (el) => act(async () => el.click());

async function assertControlsPanel(target, combobox, open) {
  assert.strictEqual(combobox.getAttribute('aria-expanded'), 'false');
  assert.strictEqual(combobox.hasAttribute('aria-controls'), false, 'no aria-controls while closed');
  await open();
  assert.strictEqual(combobox.getAttribute('aria-expanded'), 'true');
  const id = combobox.getAttribute('aria-controls');
  assert.ok(id, 'aria-controls while open');
  const panel = document.getElementById(id);
  assert.ok(panel && target.contains(panel), 'aria-controls names the rendered panel');
  return panel;
}

test('react Cascader: combobox aria-controls names the open panel and is absent when closed', async () => {
  const options = [{ value: 'th', label: 'Thailand', children: [{ value: 'bkk', label: 'Bangkok' }] }];
  const r = await render(h(Cascader, { options }));
  const combobox = r.target.querySelector('[role="combobox"]');
  const panel = await assertControlsPanel(r.target, combobox, () => click(combobox));
  assert.ok(panel.classList.contains('joy-cascader__panel'));
  await r.done();
});

test('react TreeSelect: aria-controls names the tree, and the roving tabIndex follows ArrowDown/ArrowUp', async () => {
  const treeData = [
    { key: 'a', title: 'Alpha', value: 'a' },
    { key: 'b', title: 'Beta', value: 'b' },
    { key: 'c', title: 'Gamma', value: 'c' }
  ];
  const r = await render(h(TreeSelect, { treeData }));
  const combobox = r.target.querySelector('[role="combobox"]');
  const panel = await assertControlsPanel(r.target, combobox, () => press(combobox, 'ArrowDown'));
  assert.strictEqual(panel.getAttribute('role'), 'tree');

  const stops = () => [...r.target.querySelectorAll('[role="treeitem"]')].map((n) => n.tabIndex);
  assert.deepStrictEqual(stops(), [0, -1, -1]);
  await press(combobox, 'ArrowDown');
  assert.deepStrictEqual(stops(), [-1, 0, -1]);
  await press(combobox, 'ArrowDown');
  assert.deepStrictEqual(stops(), [-1, -1, 0]);
  await press(combobox, 'ArrowUp');
  assert.deepStrictEqual(stops(), [-1, 0, -1]);
  await r.done();
});

test('react TimePicker: the trigger is a combobox whose aria-controls names the open listbox', async () => {
  const r = await render(h(TimePicker, {}));
  const combobox = r.target.querySelector('.joy-input-wrapper');
  assert.strictEqual(combobox.getAttribute('role'), 'combobox');
  const panel = await assertControlsPanel(r.target, combobox, () => press(combobox, 'Enter'));
  assert.strictEqual(panel.getAttribute('role'), 'listbox');
  await r.done();
});

test('react DateRangePicker: both inputs announce a dialog popup and its open state', async () => {
  const r = await render(h(DateRangePicker, {}));
  const inputs = [...r.target.querySelectorAll('.joy-date-range-picker__input')];
  assert.strictEqual(inputs.length, 2);
  for (const input of inputs) {
    assert.strictEqual(input.getAttribute('aria-haspopup'), 'dialog');
    assert.strictEqual(input.getAttribute('aria-expanded'), 'false');
  }
  await press(inputs[0], 'Enter');
  assert.ok(r.target.querySelector('[role="dialog"][aria-modal="true"]'), 'calendar dialog open');
  for (const input of inputs) assert.strictEqual(input.getAttribute('aria-expanded'), 'true');
  await r.done();
});

test('react Upload: Space on the dragger opens the picker without scrolling the page', async () => {
  const r = await render(h(Upload, { dragger: true }));
  const dragger = r.target.querySelector('.joy-upload-dragger');
  const fileInput = r.target.querySelector('input[type="file"]');
  let picks = 0;
  fileInput.click = () => (picks += 1);
  assert.strictEqual(await press(dragger, ' '), true, 'Space is prevented');
  assert.strictEqual(await press(dragger, 'Enter'), true, 'Enter is prevented');
  assert.strictEqual(picks, 2);
  assert.strictEqual(await press(dragger, 'a'), false, 'other keys pass through');
  await r.done();
});
