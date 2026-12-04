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
const { DatePicker } = loadComponent('DatePicker');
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

  const items = () => [...r.target.querySelectorAll('[role="treeitem"]')];
  await act(async () => items()[1].focus());
  await press(items()[1], 'ArrowDown');
  assert.deepStrictEqual(stops(), [-1, -1, 0], 'arrows work on a treeitem reached by Tab');
  assert.strictEqual(document.activeElement, items()[2], 'focus follows the roving tab stop');
  await press(items()[2], 'ArrowUp');
  assert.strictEqual(document.activeElement, items()[1]);
  await r.done();
});

test('react TreeSelect: Space typed in the search box stays text', async () => {
  const treeData = [{ key: 'a', title: 'Alpha', value: 'a' }];
  const r = await render(h(TreeSelect, { treeData, searchable: true }));
  await press(r.target.querySelector('[role="combobox"]'), 'ArrowDown');
  const search = r.target.querySelector('.joy-treeselect__search');
  assert.ok(search, 'search box rendered');
  assert.strictEqual(await press(search, ' '), false);
  assert.strictEqual(await press(search, 'ArrowLeft'), false, 'caret keys stay in the search box');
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

// APG date-picker combobox: aria-expanded is not allowed on a plain textbox (axe aria-allowed-attr).
async function assertDialogCombobox(target, inputs) {
  for (const input of inputs) {
    assert.strictEqual(input.getAttribute('role'), 'combobox');
    assert.strictEqual(input.getAttribute('aria-haspopup'), 'dialog');
    assert.strictEqual(input.getAttribute('aria-expanded'), 'false');
    assert.strictEqual(input.hasAttribute('aria-controls'), false, 'no aria-controls while closed');
  }
  await press(inputs[0], 'Enter');
  const dialog = target.querySelector('[role="dialog"][aria-modal="true"]');
  assert.ok(dialog && dialog.id, 'calendar dialog open with an id');
  for (const input of inputs) {
    assert.strictEqual(input.getAttribute('aria-expanded'), 'true');
    assert.strictEqual(input.getAttribute('aria-controls'), dialog.id);
  }
}

test('react DateRangePicker: both inputs are dialog comboboxes that name the open calendar', async () => {
  const r = await render(h(DateRangePicker, {}));
  const inputs = [...r.target.querySelectorAll('.joy-date-range-picker__input')];
  assert.strictEqual(inputs.length, 2);
  await assertDialogCombobox(r.target, inputs);
  await r.done();
});

test('react DatePicker: the input is a dialog combobox that names the open calendar', async () => {
  const r = await render(h(DatePicker, {}));
  await assertDialogCombobox(r.target, [r.target.querySelector('input[readonly]')]);
  await r.done();
});

test('react DatePicker: ArrowDown opens the calendar, like the other comboboxes', async () => {
  const r = await render(h(DatePicker, {}));
  const input = r.target.querySelector('input[readonly]');
  assert.strictEqual(await press(input, 'ArrowDown'), true);
  assert.strictEqual(input.getAttribute('aria-expanded'), 'true');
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
