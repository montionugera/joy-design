// F-116: TreeSelect search expansion, DatePicker keyboard Clear, and combobox/listbox ARIA in a real DOM.
import test from 'node:test';
import assert from 'node:assert';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

GlobalRegistrator.register();
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { loadComponent, requireFromHere } = await import('../helpers/load-tsx.js');
const { createElement: h, act } = requireFromHere('react');
const { createRoot } = requireFromHere('react-dom/client');

const { TreeSelect } = loadComponent('TreeSelect');
const { DatePicker } = loadComponent('DatePicker');
const { TimePicker } = loadComponent('TimePicker');
const { Cascader } = loadComponent('Cascader');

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

const press = async (el, key) => {
  let prevented = false;
  await act(async () => {
    prevented = !el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  });
  return prevented;
};

// Browser activation: Enter/Space on a <button> clicks it unless keydown was prevented.
const activate = async (button, key) => {
  if (!(await press(button, key))) await act(async () => button.click());
};

const type = (input, text) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });

test('react TreeSelect: flat treeData mounts and typing a search expands matching parents without an update loop', async () => {
  const errors = [];
  const original = console.error;
  console.error = (...args) => errors.push(args.map(String).join(' '));
  try {
    const flat = await render(
      h(TreeSelect, { treeData: [{ key: 'a', title: 'Alpha', value: 'a' }], treeDefaultExpandAll: true })
    );
    await press(flat.target.querySelector('[role="combobox"]'), 'ArrowDown');
    assert.strictEqual(flat.target.querySelectorAll('[role="treeitem"]').length, 1);
    await flat.done();

    const treeData = [
      {
        key: 'fruit',
        title: 'Fruit',
        value: 'fruit',
        children: [
          { key: 'apple', title: 'Apple', value: 'apple' },
          { key: 'banana', title: 'Banana', value: 'banana' }
        ]
      }
    ];
    const r = await render(h(TreeSelect, { treeData, treeDefaultExpandAll: false, searchable: true }));
    await press(r.target.querySelector('[role="combobox"]'), 'ArrowDown');
    const search = r.target.querySelector('.joy-treeselect__search');
    for (const q of ['b', 'ba', 'ban']) await type(search, q);
    const titles = [...r.target.querySelectorAll('[role="treeitem"]')].map((n) => n.textContent.trim());
    assert.ok(titles.includes('Banana'), `matched child is visible: ${titles}`);
    await r.done();
  } finally {
    console.error = original;
  }
  assert.deepStrictEqual(
    errors.filter((m) => /Maximum update depth/.test(m)),
    []
  );
});

for (const key of ['Enter', ' ']) {
  test(`react DatePicker: ${key === ' ' ? 'Space' : key} on the Clear button clears the date`, async () => {
    const changes = [];
    const r = await render(h(DatePicker, { defaultValue: '2026-01-14', onChange: (v) => changes.push(v) }));
    const clear = r.target.querySelector('.joy-date-picker__clear');
    assert.ok(clear, 'clear button rendered');
    await act(async () => clear.focus());
    await activate(clear, key);
    assert.strictEqual(r.target.querySelector('input').value, '');
    assert.deepStrictEqual(changes, ['']);
    assert.strictEqual(r.target.querySelector('[role="dialog"]'), null, 'calendar stays closed');
    await r.done();
  });
}

const comboboxes = [
  ['TimePicker', TimePicker, {}, 'Select time'],
  ['Cascader', Cascader, { options: [{ value: 'a', label: 'A' }] }, 'Select option'],
  ['TreeSelect', TreeSelect, { treeData: [{ key: 'a', title: 'A', value: 'a' }] }, 'Select tree node']
];

for (const [name, Comp, props, fallback] of comboboxes) {
  test(`react ${name}: the combobox always has an accessible name`, async () => {
    let r = await render(h(Comp, props));
    let cb = r.target.querySelector('[role="combobox"]');
    assert.strictEqual(cb.getAttribute('aria-label'), fallback);
    await r.done();

    r = await render(h(Comp, { ...props, 'aria-label': 'Pick one' }));
    cb = r.target.querySelector('[role="combobox"]');
    assert.strictEqual(cb.getAttribute('aria-label'), 'Pick one');
    assert.strictEqual(r.target.firstElementChild.hasAttribute('aria-label'), false, 'not on the wrapper');
    await r.done();

    r = await render(h(Comp, { ...props, 'aria-labelledby': 'lbl' }));
    cb = r.target.querySelector('[role="combobox"]');
    assert.strictEqual(cb.getAttribute('aria-labelledby'), 'lbl');
    assert.strictEqual(cb.hasAttribute('aria-label'), false, 'no default name next to aria-labelledby');
    assert.strictEqual(r.target.firstElementChild.hasAttribute('aria-labelledby'), false, 'not on the wrapper');
    await r.done();
  });
}

test('react TimePicker: the panel is a group of per-column listboxes of options', async () => {
  const r = await render(h(TimePicker, { defaultValue: '10:20:30' }));
  const cb = r.target.querySelector('[role="combobox"]');
  await press(cb, 'Enter');
  const panel = document.getElementById(cb.getAttribute('aria-controls'));
  assert.strictEqual(panel.getAttribute('role'), 'group');
  assert.strictEqual(panel.getAttribute('aria-label'), 'Time options');
  const lists = [...panel.querySelectorAll('[role="listbox"]')];
  assert.deepStrictEqual(
    lists.map((l) => l.getAttribute('aria-label')),
    ['Hours', 'Minutes', 'Seconds']
  );
  for (const list of lists) {
    assert.ok(list.querySelectorAll(':scope > [role="option"]').length > 0);
    assert.strictEqual(list.querySelectorAll('[aria-selected="true"]').length, 1);
  }
  await r.done();
});

test('react Cascader: the panel is a group of per-level listboxes and arrows still drive selection', async () => {
  const options = [
    {
      value: 'th',
      label: 'Thailand',
      children: [
        { value: 'bkk', label: 'Bangkok' },
        { value: 'cnx', label: 'Chiang Mai' }
      ]
    },
    { value: 'jp', label: 'Japan' }
  ];
  const changes = [];
  const r = await render(h(Cascader, { options, onChange: (v) => changes.push(v) }));
  const cb = r.target.querySelector('[role="combobox"]');
  await press(cb, 'ArrowDown');
  const panel = document.getElementById(cb.getAttribute('aria-controls'));
  assert.strictEqual(panel.getAttribute('role'), 'group');
  assert.strictEqual(panel.getAttribute('aria-label'), 'Cascader options');
  assert.strictEqual(panel.querySelector('[role="menu"], [role="menuitem"]'), null);

  await press(cb, 'ArrowRight');
  const lists = [...panel.querySelectorAll('[role="listbox"]')];
  assert.deepStrictEqual(
    lists.map((l) => l.getAttribute('aria-label')),
    ['Level 1', 'Level 2']
  );
  for (const list of lists) {
    for (const opt of list.querySelectorAll(':scope > *')) {
      assert.strictEqual(opt.getAttribute('role'), 'option');
      assert.ok(opt.hasAttribute('aria-selected'));
      assert.strictEqual(opt.hasAttribute('aria-expanded'), false);
    }
  }
  assert.strictEqual(lists[0].querySelector('[aria-selected="true"]')?.textContent.trim(), 'Thailand');

  await press(cb, 'ArrowDown');
  await press(cb, 'Enter');
  assert.deepStrictEqual(changes, [['th', 'cnx']]);
  await r.done();
});

test('react TreeSelect: the search input sits outside role="tree", which owns only treeitems', async () => {
  const treeData = [
    { key: 'fruit', title: 'Fruit', value: 'fruit', children: [{ key: 'banana', title: 'Banana', value: 'banana' }] }
  ];
  const r = await render(h(TreeSelect, { treeData, searchable: true }));
  await press(r.target.querySelector('[role="combobox"]'), 'ArrowDown');
  const tree = r.target.querySelector('[role="tree"]');
  assert.ok(tree, 'tree rendered');
  assert.strictEqual(tree.querySelector('input'), null);
  assert.ok([...tree.children].every((c) => c.getAttribute('role') === 'treeitem'));
  const controls = r.target.querySelector('[role="combobox"]').getAttribute('aria-controls');
  assert.strictEqual(document.getElementById(controls), tree, 'aria-controls names the tree');
  await r.done();
});
