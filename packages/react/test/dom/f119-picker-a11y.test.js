// F-119: picker controls carry no nested interactive content; Clear / tag-remove sit beside the combobox.
import test from 'node:test';
import assert from 'node:assert';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

GlobalRegistrator.register();
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { loadComponent, requireFromHere } = await import('../helpers/load-tsx.js');
const { createElement: h, act } = requireFromHere('react');
const { createRoot } = requireFromHere('react-dom/client');

const { TreeSelect } = loadComponent('TreeSelect');
const { TimePicker } = loadComponent('TimePicker');
const { Cascader } = loadComponent('Cascader');

window.matchMedia = (query) => ({
  matches: query.includes('prefers-reduced-motion')
});

async function render(Component, props) {
  const target = document.createElement('div');
  document.body.append(target);
  const root = createRoot(target);
  await act(async () => root.render(h(Component, props)));
  return {
    target,
    cb: () => target.querySelector('[role="combobox"]'),
    done: async () => {
      await act(async () => root.unmount());
      target.remove();
    }
  };
}

const press = async (el, key) => {
  let prevented = false;
  await act(async () => {
    prevented = !el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  });
  return prevented;
};

const activate = async (button, key) => {
  button.focus();
  if (!(await press(button, key))) await act(async () => button.click());
};

const NESTED_INTERACTIVE = 'button,input,select,textarea,a[href],[tabindex]:not([tabindex="-1"])';
const tree = [
  { key: 'a', title: 'Alpha', value: 'a' },
  { key: 'b', title: 'Beta', value: 'b' }
];

const pickers = [
  [
    'Cascader',
    () => Cascader,
    (onChange) => ({
      options: [{ value: 'a', label: 'A' }],
      value: ['a'],
      onChange
    }),
    '.joy-cascader__clear'
  ],
  [
    'TreeSelect single',
    () => TreeSelect,
    (onChange) => ({ treeData: tree, value: 'a', onChange }),
    '.joy-treeselect__clear'
  ],
  [
    'TreeSelect multiple',
    () => TreeSelect,
    (onChange) => ({
      treeData: tree,
      multiple: true,
      value: ['a', 'b'],
      onChange
    }),
    '.joy-treeselect__clear'
  ],
  ['TimePicker', () => TimePicker, (onChange) => ({ value: '10:20:30', onChange }), null]
];

for (const [name, comp, props, clearSel] of pickers) {
  test(`react ${name}: combobox has no nested interactive content and exposes popup state when open`, async () => {
    const r = await render(
      comp(),
      props(() => {})
    );
    assert.deepStrictEqual([...r.cb().querySelectorAll(NESTED_INTERACTIVE)], []);
    assert.strictEqual(r.cb().querySelector('[tabindex]:not([tabindex="-1"])'), null);
    await press(r.cb(), 'ArrowDown');
    assert.strictEqual(r.cb().getAttribute('aria-expanded'), 'true');
    assert.ok(document.getElementById(r.cb().getAttribute('aria-controls')), 'aria-controls names the popup');
    assert.deepStrictEqual([...r.cb().querySelectorAll(NESTED_INTERACTIVE)], []);
    await r.done();
  });

  if (!clearSel) continue;
  for (const key of ['Enter', ' ']) {
    test(`react ${name}: ${key === ' ' ? 'Space' : key} on Clear clears, keeps the popup closed, focuses the combobox`, async () => {
      const changes = [];
      const r = await render(
        comp(),
        props((v) => changes.push(v))
      );
      const clear = r.target.querySelector(clearSel);
      assert.ok(clear && !r.cb().contains(clear), 'clear is a sibling of the combobox');
      await activate(clear, key);
      assert.strictEqual(changes.length, 1);
      assert.ok(
        [[], ''].some((e) => JSON.stringify(e) === JSON.stringify(changes[0])),
        `cleared: ${changes[0]}`
      );
      assert.strictEqual(r.cb().getAttribute('aria-expanded'), 'false');
      assert.strictEqual(document.activeElement, r.cb());
      await r.done();
    });
  }
}

for (const key of ['Enter', ' ']) {
  test(`react TreeSelect multiple: ${key === ' ' ? 'Space' : key} on tag-remove removes one tag, popup stays closed, focus on combobox`, async () => {
    const changes = [];
    const r = await render(TreeSelect, {
      treeData: tree,
      multiple: true,
      value: ['a', 'b'],
      onChange: (v) => changes.push(v)
    });
    const field = r.target.querySelector('.joy-treeselect__field--multiple');
    assert.ok(field, 'multiple field modifier');
    const tags = field.querySelector(':scope > .joy-treeselect__tags');
    assert.ok(
      tags && tags.compareDocumentPosition(r.cb()) & Node.DOCUMENT_POSITION_FOLLOWING,
      'tags precede the combobox'
    );
    const remove = tags.querySelector('.joy-treeselect__tag-remove');
    assert.strictEqual(remove.getAttribute('aria-label'), 'Remove Alpha');
    await activate(remove, key);
    assert.deepStrictEqual(changes, [['b']]);
    assert.strictEqual(r.cb().getAttribute('aria-expanded'), 'false');
    assert.strictEqual(document.activeElement, r.cb());
    await r.done();
  });
}

test('react TreeSelect multiple: clicking a tag label or the field padding opens the popup', async () => {
  const r = await render(TreeSelect, { treeData: tree, multiple: true, value: ['a'] });
  const tag = r.target.querySelector('.joy-treeselect__tag > span');
  await act(async () => tag.click());
  assert.strictEqual(r.cb().getAttribute('aria-expanded'), 'true');
  await r.done();
});

test('react TimePicker: id, aria-label and aria-labelledby land on the combobox, not the wrapper', async () => {
  let r = await render(TimePicker, { id: 'tp', 'aria-label': 'Start time' });
  assert.strictEqual(r.cb().id, 'tp');
  assert.strictEqual(r.cb().getAttribute('aria-label'), 'Start time');
  assert.ok(r.cb().classList.contains('joy-time-picker__trigger'));
  assert.strictEqual(r.target.firstElementChild.hasAttribute('id'), false);
  assert.ok(r.cb().querySelector('.joy-time-picker__placeholder'));
  assert.strictEqual(r.cb().querySelector('.joy-input-wrapper__suffix').getAttribute('aria-hidden'), 'true');
  await r.done();

  r = await render(TimePicker, { 'aria-labelledby': 'lbl', value: '09:00:00' });
  assert.strictEqual(r.cb().getAttribute('aria-labelledby'), 'lbl');
  assert.strictEqual(r.cb().hasAttribute('aria-label'), false);
  assert.strictEqual(r.cb().querySelector('.joy-time-picker__value').textContent, '09:00:00');
  await r.done();

  r = await render(TimePicker, {});
  assert.strictEqual(r.cb().getAttribute('aria-label'), 'Select time');
  await r.done();
});

test('react TimePicker: trigger is a native button that a label[for] resolves to', async () => {
  const lab = document.createElement('label');
  lab.htmlFor = 'tp';
  document.body.append(lab);
  const r = await render(TimePicker, { id: 'tp', value: '10:20:30' });
  const t = r.cb();
  assert.strictEqual(t.tagName, 'BUTTON');
  assert.strictEqual(t.getAttribute('type'), 'button');
  assert.strictEqual(document.getElementById(lab.htmlFor), t);
  assert.strictEqual(lab.control, t, 'label for resolves natively to the labelable button trigger');
  await press(t, 'Enter');
  assert.strictEqual(t.getAttribute('aria-expanded'), 'true');
  await press(t, ' ');
  assert.strictEqual(t.getAttribute('aria-expanded'), 'true');
  await r.done();
  lab.remove();
  const d = await render(TimePicker, { disabled: true });
  assert.strictEqual(d.cb().disabled, true);
  assert.strictEqual(d.cb().hasAttribute('tabindex'), false);
  await d.done();
});
