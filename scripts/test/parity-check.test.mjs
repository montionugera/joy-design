import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  isFlutterExported,
  checkManifests,
  runParityCheck,
  classes,
  svelteRawProps,
  auditAriaComponent,
  auditAriaPair,
  checkAria,
  LEGACY_ARIA_WAIVERS
} from '../parity-check.mjs';

test('isFlutterExported returns true for existing tokens export', () => {
  // joy_tokens.g.dart is exported in joymify_flutter.dart
  assert.equal(isFlutterExported(process.cwd(), 'JoyThemeTokens'), true);
});

test('isFlutterExported returns false for unexported component', () => {
  assert.equal(isFlutterExported(process.cwd(), 'UnexportedFakeComponentXYZ'), false);
});

test('checkManifests parses manifests and verifies targets', () => {
  const checks = checkManifests(process.cwd(), { triplet: true });
  assert.ok(checks.length > 0, 'manifests must produce checks');

  const buttonReact = checks.find((c) => c.component === 'Button' && c.check.includes('React'));
  const buttonSvelte = checks.find((c) => c.component === 'Button' && c.check.includes('Svelte'));
  const buttonFlutter = checks.find((c) => c.component === 'Button' && c.check.includes('Flutter'));

  assert.ok(buttonReact, 'React check exists for Button');
  assert.equal(buttonReact.status, 'PASS');

  assert.ok(buttonSvelte, 'Svelte check exists for Button');
  assert.equal(buttonSvelte.status, 'PASS');

  assert.ok(buttonFlutter, 'Flutter check exists for Button');
});

test('classes ignores package import specifiers while detecting classes and css variables', () => {
  const sample = `
    import { Check } from '@montionugera/joy-icons/react';
    import { Logo } from '@montionugera/joy-brand';

    export function Component() {
      return (
        <div className="joy-button joy-button--primary" style={{ color: 'var(--joy-color-navy-900)' }}>
          <Check />
          <Logo />
        </div>
      );
    }
  `;

  const tokens = classes(sample);

  assert.equal(tokens.has('joy-icons'), false, 'must not capture joy-icons from package specifier');
  assert.equal(tokens.has('joy-brand'), false, 'must not capture joy-brand from package specifier');
  assert.equal(tokens.has('joy-button'), true, 'must capture joy-button class');
  assert.equal(tokens.has('joy-button--primary'), true, 'must capture joy-button--primary class');
  assert.equal(tokens.has('--joy-color-navy-900'), true, 'must capture --joy-color-navy-900 css variable');
});

test('runParityCheck passes in default twin mode', () => {
  const result = runParityCheck();
  assert.equal(result.passed, true);
  assert.equal(result.totalViolations, 0);
});

test('checkManifests skips the Flutter export check when targets.flutter is false', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'manifest-'));
  fs.mkdirSync(path.join(root, 'manifests'));
  fs.writeFileSync(
    path.join(root, 'manifests/x.json'),
    JSON.stringify({
      component: 'X',
      targets: { react: false, svelte: false, flutter: false }
    })
  );
  const checks = checkManifests(root, { triplet: true });
  assert.deepEqual(
    checks.filter((c) => c.status === 'FAIL'),
    []
  );
});

test('svelteRawProps keeps prop names that contain digits', () => {
  assert.deepEqual(svelteRawProps('interface Props {\n  player1: string;\n  seed2?: number;\n}'), ['player1', 'seed2']);
});

const rulesOf = (findings) => findings.map((f) => f.rule).sort();
const auditReact = (src) => auditAriaComponent('X', 'react', 'X.tsx', src).findings;
const auditSvelte = (src) => auditAriaComponent('X', 'svelte', 'X.svelte', src).findings;

const COMBOBOX_OK = `<div role="combobox" aria-expanded={open} aria-controls={open ? panelId : undefined}>x</div>
<div id={panelId} role="listbox">y</div>`;
const DIALOG_PICKER_OK = `<input readOnly value={v} aria-haspopup="dialog" aria-expanded={isOpen} onClick={() => setOpen(true)} />
<div role="dialog" aria-modal="true">cal</div>`;
const TAG_TSX_OK = `<span
  role={checkable ? 'checkbox' : 'status'}
  tabIndex={checkable ? 0 : undefined}
  onKeyDown={(e) => {
    if (checkable && (e.key === ' ' || e.key === 'Enter')) {
      e.preventDefault();
      handleClick();
    }
  }}
>t</span>`;

const tempRoots = [];
after(() => tempRoots.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));
function tempRoot() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aria-'));
  tempRoots.push(dir);
  return dir;
}

function writeTwin(root, name, svelte, react) {
  fs.mkdirSync(path.join(root, 'packages/svelte/src/lib'), { recursive: true });
  fs.mkdirSync(path.join(root, 'packages/react/src'), { recursive: true });
  fs.writeFileSync(path.join(root, `packages/svelte/src/lib/${name}.svelte`), svelte);
  fs.writeFileSync(path.join(root, `packages/react/src/${name}.tsx`), react);
}

test('ARIA_COMBOBOX_CONTROLS: combobox needs aria-expanded and aria-controls', () => {
  assert.deepEqual(auditReact(COMBOBOX_OK), []);
  const [f] = auditReact('<div role="combobox" aria-expanded={open}>x</div>');
  assert.equal(f.rule, 'ARIA_COMBOBOX_CONTROLS');
  assert.match(f.detail, /aria-controls/);
  assert.doesNotMatch(f.detail, /aria-expanded/);
});

test('M1: stripping aria-controls from a combobox is caught', () => {
  const mutant = COMBOBOX_OK.replace(' aria-controls={open ? panelId : undefined}', '');
  assert.deepEqual(rulesOf(auditSvelte(mutant)), ['ARIA_COMBOBOX_CONTROLS']);
});

test('M2: aria-controls on one twin only is a cross-framework drift on the other', () => {
  const svelte = '<div aria-haspopup="menu" aria-expanded={open} aria-controls={menuId}>a</div>';
  const react = '<div aria-haspopup="menu" aria-expanded={open}>a</div>';
  const findings = auditAriaPair('Dropdown', 'D.svelte', svelte, 'D.tsx', react);
  assert.deepEqual(
    findings.map((f) => [f.rule, f.framework]),
    [['CROSS_FRAMEWORK_ARIA_PARITY', 'react']]
  );
  assert.match(findings[0].detail, /aria-controls/);
});

test('ARIA_DIALOG_TRIGGER_STATE and M3: readonly trigger of a modal dialog needs aria-expanded + aria-haspopup', () => {
  assert.deepEqual(auditReact(DIALOG_PICKER_OK), []);
  const mutant = DIALOG_PICKER_OK.replace(' aria-haspopup="dialog" aria-expanded={isOpen}', '');
  const [f] = auditReact(mutant);
  assert.equal(f.rule, 'ARIA_DIALOG_TRIGGER_STATE');
  assert.equal(f.line, 1);
  assert.deepEqual(auditReact(mutant.replace(' aria-modal="true"', '')), [], 'non-modal popups are out of scope');
});

test('ARIA_TREEITEM_FOCUS_BINDING and M4: treeitem needs tabindex or container aria-activedescendant', () => {
  const ok = '<div role="tree"><div role="treeitem" tabindex={isFocused ? 0 : -1}>n</div></div>';
  assert.deepEqual(auditSvelte(ok), []);
  assert.deepEqual(rulesOf(auditSvelte(ok.replace(' tabindex={isFocused ? 0 : -1}', ''))), [
    'ARIA_TREEITEM_FOCUS_BINDING'
  ]);
  assert.deepEqual(
    auditReact('<div role="tree" aria-activedescendant={activeId}><div role="treeitem" id="a">n</div></div>'),
    []
  );
});

test('KEYBOARD_SPACE_PREVENT_DEFAULT and M5: 3-level nested inline handler without preventDefault is caught', () => {
  assert.deepEqual(auditReact(TAG_TSX_OK), []);
  const findings = auditReact(TAG_TSX_OK.replace('e.preventDefault();', ''));
  assert.deepEqual(rulesOf(findings), ['KEYBOARD_SPACE_PREVENT_DEFAULT']);
  assert.equal(findings[0].line, 1);
});

test('M8 and named handlers: Space without preventDefault on a custom role="button" is caught', () => {
  const inline = `<div role="button" tabIndex={0} onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && open()}>Open</div>`;
  assert.deepEqual(rulesOf(auditReact(inline)), ['KEYBOARD_SPACE_PREVENT_DEFAULT']);
  const named = `<script>
  function onKey(e) {
    if (e.key === ' ' || e.key === 'Enter') {
      input.click();
    }
  }
</script>
<div role="button" tabindex="0" onkeydown={onKey}>drop</div>`;
  assert.deepEqual(rulesOf(auditSvelte(named)), ['KEYBOARD_SPACE_PREVENT_DEFAULT']);
  assert.deepEqual(auditSvelte(named.replace('input.click();', 'e.preventDefault();\n      input.click();')), []);
});

test('named handler bodies skip braces inside strings', () => {
  const closeInString = `<script>
  function onKey(e) {
    const sep = '}';
    if (e.key === ' ') {
      input.click();
    }
  }
</script>
<div role="button" tabindex="0" onkeydown={onKey}>drop</div>`;
  assert.deepEqual(
    rulesOf(auditSvelte(closeInString)),
    ['KEYBOARD_SPACE_PREVENT_DEFAULT'],
    "a '}' in a string must not end the body"
  );
  const openInString = `const onKey = (e) => {
  const tpl = \`{\${e.key}\`;
  if (e.key === ' ') open(tpl);
};
const other = (e) => {
  e.preventDefault();
};
return <div role="button" tabIndex={0} onKeyDown={onKey}>Open</div>;`;
  assert.deepEqual(
    rulesOf(auditReact(openInString)),
    ['KEYBOARD_SPACE_PREVENT_DEFAULT'],
    "a '{' in a string must not pull the next function into the body"
  );
  const commentApostrophe = `function onKey(e) {
  // don't open twice
  if (e.key === ' ') {
    input.click();
  }
}
function other(e) {
  e.preventDefault();
}
return <div role="button" tabIndex={0} onKeyDown={onKey}>Open</div>;`;
  assert.deepEqual(
    rulesOf(auditReact(commentApostrophe)),
    ['KEYBOARD_SPACE_PREVENT_DEFAULT'],
    'an apostrophe in a comment'
  );
  const regexQuote = `const onKey = (e) => {
  if (/'/.test(e.key)) return;
  if (e.key === ' ') open();
};
const other = (e) => {
  e.preventDefault();
};
return <div role="button" tabIndex={0} onKeyDown={onKey}>Open</div>;`;
  assert.deepEqual(rulesOf(auditReact(regexQuote)), ['KEYBOARD_SPACE_PREVENT_DEFAULT'], 'a lone quote in a regex');
  assert.deepEqual(
    auditReact(
      openInString.replace("if (e.key === ' ') open(tpl);", "if (e.key === ' ') { e.preventDefault(); open(tpl); }")
    ),
    []
  );
});

test('M6: aria-modal on one twin only is a cross-framework drift', () => {
  const svelte = '<div role="dialog" aria-modal="true">m</div>';
  const findings = auditAriaPair('Modal', 'M.svelte', svelte, 'M.tsx', '<div role="dialog">m</div>');
  assert.deepEqual(
    findings.map((f) => [f.rule, f.framework]),
    [['CROSS_FRAMEWORK_ARIA_PARITY', 'react']]
  );
});

test('M7: combobox on one twin and role="button" on the other drifts role and aria-controls', () => {
  const react = '<div role="button" aria-expanded={isOpen}>t</div>';
  const findings = auditAriaPair('TimePicker', 'T.svelte', COMBOBOX_OK, 'T.tsx', react);
  assert.equal(findings.length, 2);
  assert.ok(findings.every((f) => f.rule === 'CROSS_FRAMEWORK_ARIA_PARITY' && f.framework === 'react'));
  assert.ok(findings.some((f) => /role="combobox"/.test(f.detail)));
  assert.ok(findings.some((f) => /aria-controls/.test(f.detail)));
});

test('clean decoys: native button, commented-out roles, hook-delegated dialogs and combobox twins', () => {
  assert.deepEqual(auditReact(`<button type="button" onKeyDown={(e) => e.key === ' ' && open()}>Run</button>`), []);
  assert.deepEqual(
    auditReact(
      '// <div role="combobox" aria-expanded={open} />\n/* <div role="treeitem" /> */\n<button type="button">OK</button>'
    ),
    []
  );
  assert.deepEqual(auditSvelte('<!-- <div role="treeitem"></div> -->\n<p>ok</p>'), []);
  const hookDialogReact = `const ref = useRef(null);
useDialog(open, ref, (e) => onClose(e));
openOverlay(ref);
return <div role="presentation"><div ref={ref} role="dialog" aria-modal="true">x</div></div>;`;
  const dialogSvelte =
    "<div role=\"presentation\"><div role={role === 'alertdialog' ? 'alertdialog' : 'dialog'} aria-modal=\"true\">x</div></div>";
  for (const name of ['Modal', 'Drawer', 'CommandPalette']) {
    assert.deepEqual(auditAriaPair(name, 'a.svelte', dialogSvelte, 'a.tsx', hookDialogReact), [], name);
  }
  assert.deepEqual(auditAriaPair('Mentions', 'a.svelte', COMBOBOX_OK, 'a.tsx', COMBOBOX_OK), []);
});

test('real hook-delegated twins (Modal, Drawer, CommandPalette, Mentions) carry no ARIA finding', () => {
  const { findings, waived } = checkAria(process.cwd(), {
    noWaivers: true,
    components: ['Modal', 'Drawer', 'CommandPalette', 'Mentions']
  });
  assert.deepEqual([...findings, ...waived], []);
});

test('waivers are per component, framework and rule, capped by count', () => {
  const root = tempRoot();
  const bad = '<div role="combobox" aria-expanded={o}>a</div><div role="combobox" aria-expanded={o}>b</div>';
  writeTwin(root, 'Box', bad, bad);
  const components = ['Box'];

  const raw = checkAria(root, { components, noWaivers: true });
  assert.equal(raw.findings.length, 4);
  assert.deepEqual(raw.waived, []);

  const waivers = {
    Box: {
      svelte: { ARIA_COMBOBOX_CONTROLS: 2 },
      react: { ARIA_COMBOBOX_CONTROLS: 1 }
    }
  };
  const capped = checkAria(root, { components, waivers });
  assert.equal(capped.waived.length, 3);
  assert.deepEqual(
    capped.findings.map((f) => [f.framework, f.rule]),
    [['react', 'ARIA_COMBOBOX_CONTROLS']]
  );
  assert.deepEqual(capped.stale, []);

  assert.equal(checkAria(root, { components, waivers, noWaivers: true }).waived.length, 0, '--no-waivers wins');
});

test('a waiver that matches fewer findings than its count is stale and fails closed', () => {
  const root = tempRoot();
  writeTwin(root, 'Box', COMBOBOX_OK, COMBOBOX_OK);
  const waivers = { Box: { react: { ARIA_COMBOBOX_CONTROLS: 1, 'CROSS_FRAMEWORK_ARIA_PARITY:aria-controls': 1 } } };
  const result = checkAria(root, { components: ['Box'], waivers });
  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.stale, [
    { component: 'Box', framework: 'react', rule: 'ARIA_COMBOBOX_CONTROLS', count: 1, matched: 0 },
    { component: 'Box', framework: 'react', rule: 'CROSS_FRAMEWORK_ARIA_PARITY:aria-controls', count: 1, matched: 0 }
  ]);
  assert.deepEqual(
    checkAria(root, { components: ['Box'], waivers, side: 'react' }).stale.map((w) => w.rule),
    ['ARIA_COMBOBOX_CONTROLS'],
    'lane mode never runs the cross-framework rule, so its waivers are not stale there'
  );
  assert.deepEqual(checkAria(root, { components: ['Box'], waivers, side: 'svelte' }).stale, []);

  const one = '<div role="combobox" aria-expanded={o}>a</div>';
  writeTwin(root, 'Half', one, one);
  const partial = checkAria(root, {
    components: ['Half'],
    waivers: { Half: { react: { ARIA_COMBOBOX_CONTROLS: 2 } } }
  });
  assert.deepEqual(partial.stale, [
    { component: 'Half', framework: 'react', rule: 'ARIA_COMBOBOX_CONTROLS', count: 2, matched: 1 }
  ]);
});

test('a waiver naming an unknown component fails loudly instead of being skipped', () => {
  const root = tempRoot();
  writeTwin(root, 'Box', COMBOBOX_OK, COMBOBOX_OK);
  assert.throws(
    () => checkAria(root, { components: ['Box'], waivers: { Cascdaer: { react: { ARIA_COMBOBOX_CONTROLS: 1 } } } }),
    /LEGACY_ARIA_WAIVERS names "Cascdaer", which is not in COMPONENTS/
  );
  assert.throws(
    () =>
      checkAria(root, {
        components: ['Box'],
        side: 'svelte',
        waivers: { Cascdaer: { react: { ARIA_COMBOBOX_CONTROLS: 1 } } }
      }),
    /"Cascdaer"/,
    'lane mode still rejects the name'
  );
  const known = checkAria(root, {
    components: ['Box'],
    waivers: { Cascader: { react: { ARIA_COMBOBOX_CONTROLS: 1 } } }
  });
  assert.deepEqual(known.stale, [], 'a known component outside the checked subset is not judged');
});

test('cross-framework waivers name the drifting attribute, so a swap of drift fails', () => {
  const root = tempRoot();
  writeTwin(root, 'Dlg', '<div role="dialog" aria-modal="true">m</div>', '<div role="dialog">m</div>');
  const waivers = { Dlg: { react: { 'CROSS_FRAMEWORK_ARIA_PARITY:aria-controls': 1 } } };
  const result = checkAria(root, { components: ['Dlg'], waivers });
  assert.deepEqual(
    result.findings.map((f) => [f.rule, f.attr]),
    [['CROSS_FRAMEWORK_ARIA_PARITY', 'aria-modal']]
  );
  assert.equal(result.stale.length, 1);
});

test('LEGACY_ARIA_WAIVERS entries are exact counts keyed by known rules', () => {
  const rules = new Set([
    'ARIA_COMBOBOX_CONTROLS',
    'ARIA_DIALOG_TRIGGER_STATE',
    'ARIA_TREEITEM_FOCUS_BINDING',
    'KEYBOARD_SPACE_PREVENT_DEFAULT',
    ...['combobox', 'aria-controls', 'aria-expanded', 'aria-modal', 'treeitem-focus'].map(
      (a) => `CROSS_FRAMEWORK_ARIA_PARITY:${a}`
    )
  ]);
  for (const [comp, byFw] of Object.entries(LEGACY_ARIA_WAIVERS)) {
    for (const [fw, byRule] of Object.entries(byFw)) {
      assert.ok(['svelte', 'react'].includes(fw), `${comp}: framework ${fw}`);
      for (const [rule, count] of Object.entries(byRule)) {
        assert.ok(rules.has(rule), `${comp}/${fw}: unknown rule ${rule}`);
        assert.ok(Number.isInteger(count) && count > 0, `${comp}/${fw}/${rule}: count ${count}`);
      }
    }
  }
});

test('Space handlers: useCallback, typed arrows, inline calls to named handlers and e.code are resolved', () => {
  const wrap = (decl, attr = 'onKeyDown={onKey}') => `${decl}\n<div role="button" tabIndex={0} ${attr}>x</div>`;
  const cases = [
    wrap(`const onKey = React.useCallback((e: React.KeyboardEvent) => {\n  if (e.key === ' ') open();\n}, []);`),
    wrap(`const onKey = (e: KeyboardEvent): void => {\n  if (e.key === ' ') open();\n};`),
    wrap(`function onKey(e) {\n  if (e.key === ' ') open();\n}`, 'onKeyDown={(e) => onKey(e)}'),
    `<div role="button" tabIndex={0} onKeyDown={(e) => e.code === 'Space' && open()}>x</div>`
  ];
  for (const src of cases) {
    assert.deepEqual(rulesOf(auditReact(src)), ['KEYBOARD_SPACE_PREVENT_DEFAULT'], src);
    assert.deepEqual(auditReact(src.replace('open()', '(e.preventDefault(), open())')), [], src);
  }
});

test('conditional combobox and treeitem roles are checked', () => {
  assert.deepEqual(rulesOf(auditReact(`<div role={open ? 'combobox' : undefined} aria-expanded={open}>x</div>`)), [
    'ARIA_COMBOBOX_CONTROLS'
  ]);
  assert.deepEqual(rulesOf(auditSvelte(`<div role={leaf ? 'treeitem' : 'group'}>x</div>`)), [
    'ARIA_TREEITEM_FOCUS_BINDING'
  ]);
});

test('aria-readonly is not a readonly input, and comparisons are not tags', () => {
  const dialog = '<div role="dialog" aria-modal="true">cal</div>';
  assert.deepEqual(auditReact(`<input aria-readonly="false" value={v} />\n${dialog}`), []);
  const src = `const ok = n<limit ? a : b;\n<div role="combobox" aria-expanded={o}>x</div>`;
  const findings = auditReact(src);
  assert.deepEqual(rulesOf(findings), ['ARIA_COMBOBOX_CONTROLS']);
  assert.equal(findings[0].line, 2);
});

test('svelte markup glued to text is scanned; script comparisons are not', () => {
  const src = `<script>\n  const ok = n<limit ? a : b;\n</script>\n<label>Name<div role="combobox" aria-expanded={o}>x</div></label>`;
  const findings = auditSvelte(src);
  assert.deepEqual(rulesOf(findings), ['ARIA_COMBOBOX_CONTROLS']);
  assert.equal(findings[0].line, 4);
});

test('Space via switch case or a key list is detected', () => {
  const sw = `function onKey(e) {\n  switch (e.key) {\n    case ' ':\n      open();\n  }\n}\n<div role="button" tabIndex={0} onKeyDown={onKey}>x</div>`;
  assert.deepEqual(rulesOf(auditReact(sw)), ['KEYBOARD_SPACE_PREVENT_DEFAULT']);
  const list = `<div role="button" tabIndex={0} onKeyDown={(e) => [' ', 'Enter'].includes(e.key) && open()}>x</div>`;
  assert.deepEqual(rulesOf(auditReact(list)), ['KEYBOARD_SPACE_PREVENT_DEFAULT']);
});

test('M9: aria-activedescendant only in a comment does not make a treeitem focusable', () => {
  const tree = '<div role="tree"><div role="treeitem" id="a">n</div></div>';
  for (const [audit, comment] of [
    [auditReact, '// focus via aria-activedescendant'],
    [auditReact, '/* aria-activedescendant={activeId} */'],
    [auditReact, '{/* aria-activedescendant={activeId} */}'],
    [auditSvelte, '<!-- aria-activedescendant={activeId} -->'],
    [auditReact, '<kbd>`</kbd>\n{/* aria-activedescendant={activeId} */}'],
    [auditSvelte, '<p>press <kbd>`</kbd></p>\n<!-- aria-activedescendant={activeId} -->'],
    [auditReact, 'const x = 1;// aria-activedescendant={activeId}'],
    [auditReact, "const doc = 'aria-activedescendant';"],
    [auditReact, 'const s = `${/* aria-activedescendant */ x}`;'],
    [auditReact, "<p>don't {/* aria-activedescendant */} can't</p>"]
  ]) {
    assert.deepEqual(rulesOf(audit(`${comment}\n${tree}`)), ['ARIA_TREEITEM_FOCUS_BINDING'], comment);
  }
  const real = '<div role="tree" aria-activedescendant={activeId}><div role="treeitem" id="a">n</div></div>';
  assert.deepEqual(auditReact(`// roving focus\n${real}`), []);
  assert.deepEqual(auditSvelte(real), []);
});

test('comment markers inside strings do not hide the tags after them', () => {
  const combobox = '<div role="combobox" aria-expanded={o}>x</div>';
  for (const before of [
    '<input type="file" accept="image/*" />',
    '<span title="a // b">t</span>',
    `<span title='<!-- not a comment'>t</span>`
  ]) {
    const findings = auditReact(`${before}\n${combobox}\n<p>end */ --></p>`);
    assert.deepEqual(rulesOf(findings), ['ARIA_COMBOBOX_CONTROLS'], before);
    assert.equal(findings[0].line, 2, before);
  }
});

test('M10: concise expression-bodied arrow handlers are resolved', () => {
  const wrap = (decl, attr = 'onKeyDown={onKeyDown}') => `${decl}\n<div role="button" tabIndex={0} ${attr}>x</div>`;
  const spaceNoPrevent = [
    wrap(`const onKeyDown = (e) => e.key === ' ' && toggle();`),
    wrap(`const onKeyDown = e => e.key === ' ' && toggle()`),
    wrap(`const onKeyDown = (e: React.KeyboardEvent): void =>\n  e.key === ' ' &&\n  toggle();`),
    wrap(`const onKeyDown = React.useCallback((e) => e.key === ' ' && toggle(), []);`),
    wrap(`function handleKey(e) {\n  if (e.key === ' ') toggle();\n}\nconst onKeyDown = (e) => handleKey(e);`),
    wrap(`function handleKey(e) {\n  if (e.key === ' ') toggle();\n}\nconst onKeyDown = (e) => {\n  handleKey(e);\n};`),
    `<script>\n  const onKeyDown = (e) => e.key === ' ' && toggle();\n</script>\n<div role="button" tabindex="0" onkeydown={onKeyDown}>x</div>`
  ];
  for (const src of spaceNoPrevent) {
    const audit = src.startsWith('<script>') ? auditSvelte : auditReact;
    assert.deepEqual(rulesOf(audit(src)), ['KEYBOARD_SPACE_PREVENT_DEFAULT'], src);
    assert.deepEqual(audit(src.replace('toggle()', '(e.preventDefault(), toggle())')), [], src);
  }
  const notSpace = [
    wrap(
      `const onKeyDown = (e) => e.key === 'Enter' && toggle();\nconst other = () => {\n  if (e.key === ' ') x();\n};`
    ),
    wrap(`function handleKey(e) {\n  if (e.key === 'Enter') toggle();\n}\nconst onKeyDown = (e) => handleKey(e);`)
  ];
  notSpace.push(wrap(`const onKeyDown = (e) => ref.current!\nconst other = () => {\n  if (e.key === ' ') x();\n};`));
  for (const src of notSpace) assert.deepEqual(auditReact(src), [], src);
});

test('runParityCheck rejects an unknown side instead of passing silently', () => {
  assert.throws(() => runParityCheck({ side: 'triplet' }), /unknown --side/);
});

test('runParityCheck fails on a stale ARIA waiver injected into the live repo', () => {
  const ariaWaivers = {
    ...LEGACY_ARIA_WAIVERS,
    Button: { react: { ARIA_COMBOBOX_CONTROLS: 1 } }
  };
  const result = runParityCheck({ ariaWaivers });
  assert.equal(result.passed, false);
  assert.ok(result.checks.some((c) => c.component === 'Button' && /stale LEGACY_ARIA_WAIVERS/.test(c.check)));
});

test('--side limits ARIA findings to that framework', () => {
  const root = tempRoot();
  writeTwin(root, 'Box', '<div role="combobox">a</div>', COMBOBOX_OK);
  const components = ['Box'];
  assert.deepEqual(
    checkAria(root, { components, noWaivers: true }).findings.map((f) => f.framework),
    ['svelte', 'svelte', 'svelte'],
    'twin mode: own rule plus aria-controls/aria-expanded drift'
  );
  assert.deepEqual(checkAria(root, { components, noWaivers: true, side: 'react' }).findings, []);
  assert.deepEqual(
    checkAria(root, {
      components,
      noWaivers: true,
      side: 'svelte'
    }).findings.map((f) => f.rule),
    ['ARIA_COMBOBOX_CONTROLS']
  );
});

test('CLI --no-waivers --json reports every ARIA finding unwaived', () => {
  let out;
  try {
    out = execFileSync('node', ['scripts/parity-check.mjs', '--no-waivers', '--json'], { encoding: 'utf8' });
  } catch (e) {
    out = e.stdout;
  }
  const result = JSON.parse(out);
  assert.deepEqual(result.aria.waived, []);
  assert.deepEqual(result.aria.stale, []);
  assert.deepEqual(result.aria.findings, checkAria(process.cwd(), { noWaivers: true }).findings);
});
