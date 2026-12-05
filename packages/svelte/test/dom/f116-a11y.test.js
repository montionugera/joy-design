// F-116: TreeSelect effect loops, DatePicker keyboard Clear, and combobox/listbox ARIA in a real DOM.
import test from 'node:test';
import assert from 'node:assert';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

GlobalRegistrator.register();
globalThis.__svelteCompile = 'client';
const { registerSvelteHooks } = await import('../helpers/svelte-hooks.js');
registerSvelteHooks();

const { mount, unmount, flushSync, tick } = await import('svelte');
const load = async (name) => (await import(`../../src/lib/${name}.svelte`)).default;
const TreeSelect = await load('TreeSelect');
const DatePicker = await load('DatePicker');
const TimePicker = await load('TimePicker');
const Cascader = await load('Cascader');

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

const settle = async () => {
  flushSync();
  await tick();
  flushSync();
};

const press = async (el, key) => {
  const prevented = !el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  await settle();
  return prevented;
};

// Browser activation: Enter/Space on a <button> clicks it unless keydown was prevented.
const activate = async (button, key) => {
  if (!(await press(button, key))) button.click();
  await settle();
};

async function captureEffectLoops(fn) {
  const seen = [];
  const original = console.error;
  console.error = (...args) => {
    seen.push(args.map(String).join(' '));
    original(...args);
  };
  try {
    await fn();
  } catch (err) {
    seen.push(String(err?.message ?? err));
  } finally {
    console.error = original;
  }
  return seen.filter((m) => m.includes('effect_update_depth_exceeded'));
}

const nested = [
  {
    key: 'fruit',
    title: 'Fruit',
    value: 'fruit',
    children: [
      { key: 'apple', title: 'Apple', value: 'apple' },
      { key: 'banana', title: 'Banana', value: 'banana' }
    ]
  },
  { key: 'veg', title: 'Veg', value: 'veg', children: [{ key: 'kale', title: 'Kale', value: 'kale' }] }
];

test('svelte TreeSelect: flat treeData with treeDefaultExpandAll mounts without an effect loop', async () => {
  let r;
  const loops = await captureEffectLoops(async () => {
    r = render(TreeSelect, {
      treeData: [
        { key: 'a', title: 'Alpha', value: 'a' },
        { key: 'b', title: 'Beta', value: 'b' }
      ],
      treeDefaultExpandAll: true
    });
    await settle();
    await press(r.target.querySelector('[role="combobox"]'), 'ArrowDown');
  });
  assert.deepStrictEqual(loops, []);
  assert.strictEqual(r.target.querySelectorAll('[role="treeitem"]').length, 2);
  r.done();
});

test('svelte TreeSelect: typing a search expands matching parents without an effect loop', async () => {
  let r;
  const loops = await captureEffectLoops(async () => {
    r = render(TreeSelect, { treeData: nested, treeDefaultExpandAll: false, searchable: true });
    await press(r.target.querySelector('[role="combobox"]'), 'ArrowDown');
    const search = r.target.querySelector('.joy-treeselect__search');
    for (const q of ['b', 'ba', 'ban']) {
      search.value = q;
      search.dispatchEvent(new Event('input', { bubbles: true }));
      await settle();
    }
  });
  assert.deepStrictEqual(loops, []);
  const titles = [...r.target.querySelectorAll('[role="treeitem"]')].map((n) => n.textContent.trim());
  assert.ok(titles.includes('Banana'), `matched child is visible: ${titles}`);
  const fruit = [...r.target.querySelectorAll('[role="treeitem"]')].find((n) => n.textContent.includes('Fruit'));
  assert.strictEqual(fruit.getAttribute('aria-expanded'), 'true');
  r.done();
});

for (const key of ['Enter', ' ']) {
  test(`svelte DatePicker: ${key === ' ' ? 'Space' : key} on the Clear button clears the date`, async () => {
    const changes = [];
    const r = render(DatePicker, { value: '2026-01-14', onchange: (v) => changes.push(v) });
    const clear = r.target.querySelector('.joy-date-picker__clear');
    assert.ok(clear, 'clear button rendered');
    clear.focus();
    await activate(clear, key);
    assert.strictEqual(r.target.querySelector('input').value, '');
    assert.deepStrictEqual(changes, ['']);
    assert.strictEqual(r.target.querySelector('[role="dialog"]'), null, 'calendar stays closed');
    r.done();
  });
}

const comboboxes = [
  ['TimePicker', () => TimePicker, {}, 'Select time'],
  ['Cascader', () => Cascader, { options: [{ value: 'a', label: 'A' }] }, 'Select option'],
  ['TreeSelect', () => TreeSelect, { treeData: [{ key: 'a', title: 'A', value: 'a' }] }, 'Select tree node']
];

for (const [name, comp, props, fallback] of comboboxes) {
  test(`svelte ${name}: the combobox always has an accessible name`, async () => {
    let r = render(comp(), props);
    let cb = r.target.querySelector('[role="combobox"]');
    assert.strictEqual(cb.getAttribute('aria-label'), fallback);
    r.done();

    r = render(comp(), { ...props, 'aria-label': 'Pick one' });
    cb = r.target.querySelector('[role="combobox"]');
    assert.strictEqual(cb.getAttribute('aria-label'), 'Pick one');
    assert.strictEqual(r.target.firstElementChild.hasAttribute('aria-label'), false, 'not on the wrapper');
    r.done();

    r = render(comp(), { ...props, 'aria-labelledby': 'lbl' });
    cb = r.target.querySelector('[role="combobox"]');
    assert.strictEqual(cb.getAttribute('aria-labelledby'), 'lbl');
    assert.strictEqual(cb.hasAttribute('aria-label'), false, 'no default name next to aria-labelledby');
    assert.strictEqual(r.target.firstElementChild.hasAttribute('aria-labelledby'), false, 'not on the wrapper');
    r.done();
  });
}

test('svelte TimePicker: the panel is a group of per-column listboxes of options', async () => {
  const r = render(TimePicker, { value: '10:20:30' });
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
    const opts = list.querySelectorAll(':scope > [role="option"]');
    assert.ok(opts.length > 0);
    assert.strictEqual(list.querySelectorAll('[aria-selected="true"]').length, 1);
  }
  r.done();
});

test('svelte Cascader: the panel is a group of per-level listboxes and arrows still drive selection', async () => {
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
  const r = render(Cascader, { options, onchange: (v) => changes.push(v) });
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
  const selected = lists[0].querySelector('[aria-selected="true"]');
  assert.strictEqual(selected?.textContent.trim(), 'Thailand');

  await press(cb, 'ArrowDown');
  await press(cb, 'Enter');
  assert.deepStrictEqual(changes, [['th', 'cnx']]);
  r.done();
});

test('svelte TreeSelect: the search input sits outside role="tree", which owns only treeitems', async () => {
  const r = render(TreeSelect, { treeData: nested, searchable: true });
  await press(r.target.querySelector('[role="combobox"]'), 'ArrowDown');
  const tree = r.target.querySelector('[role="tree"]');
  assert.ok(tree, 'tree rendered');
  assert.strictEqual(tree.querySelector('input'), null);
  assert.ok([...tree.children].every((c) => c.getAttribute('role') === 'treeitem'));
  const controls = r.target.querySelector('[role="combobox"]').getAttribute('aria-controls');
  assert.strictEqual(document.getElementById(controls), tree, 'aria-controls names the tree');
  r.done();
});
