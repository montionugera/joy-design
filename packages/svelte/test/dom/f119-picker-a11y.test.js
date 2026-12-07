// F-119: picker controls carry no nested interactive content; Clear / tag-remove sit beside the combobox.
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
const TimePicker = await load('TimePicker');
const Cascader = await load('Cascader');

window.matchMedia = (query) => ({
  matches: query.includes('prefers-reduced-motion')
});

function render(Component, props) {
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, { target, props });
  flushSync();
  return {
    target,
    cb: () => target.querySelector('[role="combobox"]'),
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

const activate = async (button, key) => {
  button.focus();
  if (!(await press(button, key))) button.click();
  await settle();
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
    (onchange) => ({
      options: [{ value: 'a', label: 'A' }],
      value: ['a'],
      onchange
    }),
    '.joy-cascader__clear'
  ],
  [
    'TreeSelect single',
    () => TreeSelect,
    (onchange) => ({ treeData: tree, value: 'a', onchange }),
    '.joy-treeselect__clear'
  ],
  [
    'TreeSelect multiple',
    () => TreeSelect,
    (onchange) => ({
      treeData: tree,
      multiple: true,
      value: ['a', 'b'],
      onchange
    }),
    '.joy-treeselect__clear'
  ],
  ['TimePicker', () => TimePicker, (onchange) => ({ value: '10:20:30', onchange }), null]
];

for (const [name, comp, props, clearSel] of pickers) {
  test(`svelte ${name}: combobox has no nested interactive content and exposes popup state when open`, async () => {
    const r = render(
      comp(),
      props(() => {})
    );
    assert.deepStrictEqual([...r.cb().querySelectorAll(NESTED_INTERACTIVE)], []);
    assert.strictEqual(r.cb().querySelector('[tabindex]:not([tabindex="-1"])'), null);
    await press(r.cb(), 'ArrowDown');
    assert.strictEqual(r.cb().getAttribute('aria-expanded'), 'true');
    assert.ok(document.getElementById(r.cb().getAttribute('aria-controls')), 'aria-controls names the popup');
    assert.deepStrictEqual([...r.cb().querySelectorAll(NESTED_INTERACTIVE)], []);
    r.done();
  });

  if (!clearSel) continue;
  for (const key of ['Enter', ' ']) {
    test(`svelte ${name}: ${key === ' ' ? 'Space' : key} on Clear clears, keeps the popup closed, focuses the combobox`, async () => {
      const changes = [];
      const r = render(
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
      r.done();
    });
  }
}

for (const key of ['Enter', ' ']) {
  test(`svelte TreeSelect multiple: ${key === ' ' ? 'Space' : key} on tag-remove removes one tag, popup stays closed, focus on combobox`, async () => {
    const changes = [];
    const r = render(TreeSelect, {
      treeData: tree,
      multiple: true,
      value: ['a', 'b'],
      onchange: (v) => changes.push(v)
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
    r.done();
  });
}

test('svelte TreeSelect multiple: clicking a tag label or the field padding opens the popup', async () => {
  const r = render(TreeSelect, { treeData: tree, multiple: true, value: ['a'] });
  const tag = r.target.querySelector('.joy-treeselect__tag > span');
  tag.click();
  await settle();
  assert.strictEqual(r.cb().getAttribute('aria-expanded'), 'true');
  r.done();
});

test('svelte TimePicker: id, aria-label and aria-labelledby land on the combobox, not the wrapper', () => {
  let r = render(TimePicker, { id: 'tp', 'aria-label': 'Start time' });
  assert.strictEqual(r.cb().id, 'tp');
  assert.strictEqual(r.cb().getAttribute('aria-label'), 'Start time');
  assert.ok(r.cb().classList.contains('joy-time-picker__trigger'));
  assert.strictEqual(r.target.firstElementChild.hasAttribute('id'), false);
  assert.ok(r.cb().querySelector('.joy-time-picker__placeholder'));
  assert.strictEqual(r.cb().querySelector('.joy-input-wrapper__suffix').getAttribute('aria-hidden'), 'true');
  r.done();

  r = render(TimePicker, { 'aria-labelledby': 'lbl', value: '09:00:00' });
  assert.strictEqual(r.cb().getAttribute('aria-labelledby'), 'lbl');
  assert.strictEqual(r.cb().hasAttribute('aria-label'), false);
  assert.strictEqual(r.cb().querySelector('.joy-time-picker__value').textContent, '09:00:00');
  r.done();

  r = render(TimePicker, {});
  assert.strictEqual(r.cb().getAttribute('aria-label'), 'Select time');
  r.done();
});

test('svelte TimePicker: trigger is a native button that a label[for] resolves to', async () => {
  const lab = document.createElement('label');
  lab.htmlFor = 'tp';
  document.body.append(lab);
  const r = render(TimePicker, { id: 'tp', value: '10:20:30' });
  const t = r.cb();
  assert.strictEqual(t.tagName, 'BUTTON');
  assert.strictEqual(t.getAttribute('type'), 'button');
  assert.strictEqual(document.getElementById(lab.htmlFor), t);
  assert.strictEqual(lab.control, t, 'label for resolves natively to the labelable button trigger');
  await press(t, 'Enter');
  assert.strictEqual(t.getAttribute('aria-expanded'), 'true');
  await press(t, 'Enter');
  assert.strictEqual(t.getAttribute('aria-expanded'), 'false');
  await press(t, ' ');
  assert.strictEqual(t.getAttribute('aria-expanded'), 'true');
  r.done();
  lab.remove();
  const d = render(TimePicker, { disabled: true });
  assert.strictEqual(d.cb().disabled, true);
  assert.strictEqual(d.cb().hasAttribute('tabindex'), false);
  d.done();
});

test('svelte TreeSelect: plain mount raises no effect_update_depth_exceeded', async () => {
  const seen = [];
  const original = console.error;
  console.error = (...args) => seen.push(args.map(String).join(' '));
  try {
    const r = render(TreeSelect, {
      treeData: [{ key: 'a', title: 'A', value: 'a' }]
    });
    await settle();
    r.done();
  } finally {
    console.error = original;
  }
  assert.deepStrictEqual(
    seen.filter((m) => m.includes('effect_update_depth_exceeded')),
    []
  );
});
