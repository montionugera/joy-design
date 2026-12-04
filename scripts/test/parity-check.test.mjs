import test from 'node:test';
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
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aria-'));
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

test('a waiver that matches no finding is stale and fails closed', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aria-'));
  writeTwin(root, 'Box', COMBOBOX_OK, COMBOBOX_OK);
  const waivers = {
    Box: {
      react: { ARIA_COMBOBOX_CONTROLS: 1, CROSS_FRAMEWORK_ARIA_PARITY: 1 }
    }
  };
  const result = checkAria(root, { components: ['Box'], waivers });
  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.stale, [
    { component: 'Box', framework: 'react', rule: 'ARIA_COMBOBOX_CONTROLS' },
    {
      component: 'Box',
      framework: 'react',
      rule: 'CROSS_FRAMEWORK_ARIA_PARITY'
    }
  ]);
  assert.deepEqual(
    checkAria(root, { components: ['Box'], waivers, side: 'react' }).stale.map((w) => w.rule),
    ['ARIA_COMBOBOX_CONTROLS'],
    'lane mode never runs the cross-framework rule, so its waivers are not stale there'
  );
  assert.deepEqual(checkAria(root, { components: ['Box'], waivers, side: 'svelte' }).stale, []);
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
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aria-'));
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
  assert.equal(result.passed, result.aria.findings.length === 0 && result.totalViolations === 0);
});
