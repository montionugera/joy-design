# F-119 plan (wave-team, single-worktree mode)

Goal (verbatim, brief TASK-DESIGN-JOYDESIGN-335-FINUI-A11Y): Ship joy-design v3.35 on release/3.35 (held before promote for Gate C + Audy §4 Result Audit) implementing design-report.md P0 #2 + P1 #4 Slice 1: (1) additive preset.linear + --joy-border-alpha-* + color-scheme; (2) FinUI polarity tokens + [data-fin-mode="colorblind"]; (3) picker a11y fixes (F-116 Cascader/TreeSelect Clear & tag-remove, TreeSelect.svelte mount loop, F-115 TimePicker input removal + id/aria-label/aria-labelledby); (4) F-094 /design/brand/* 404 fix + Playwright 200 test.

Lanes edit only their `owns[]`; lanes never `git add/commit`; the orchestrator (acting integrator) commits once per wave after `validate_org.py check-diff`.

## Frozen contract C1: token names (Wave 1a emits, all later waves consume)

- `--joy-border-alpha-{subtle,default,strong}` (tokens.json `semantic.{light,dark}.border-alpha`)
- `--joy-fin-{up,down,long,short,flat}` and `--joy-fin-{...}-bg` (tokens.json `semantic.{light,dark}.fin`)
- `[data-fin-mode="colorblind"]` overrides up/down/long/short (+ -bg) for light, `[data-theme="dark"] [data-fin-mode="colorblind"]` / `[data-theme="dark"][data-fin-mode="colorblind"]`, and the prefers-color-scheme dark block; values stored in tokens.json (e.g. `semantic.{light,dark}.fin-colorblind`), never as literals in build.js
- `[data-palette="linear"]` light + dark (tokens.json `preset.linear`)
- `color-scheme: light|dark` in root / `[data-theme="light"]` / `[data-theme="dark"]` / media-dark

## Frozen contract C2: picker DOM (Wave 1a writes CSS, Wave 2 writes markup, Wave 3 mirrors in hub demos)

Cascader (TreeSelect identical with `joy-treeselect`):
```
div.joy-cascader[--disabled][--open]           root, unchanged
  div.joy-cascader__field                      NEW: position:relative; carries no role
    div.joy-cascader__control[role=combobox]   aria-expanded, aria-controls, aria-haspopup, tabindex 0
      span.joy-cascader__value | span.joy-cascader__placeholder
      span.joy-cascader__arrow[aria-hidden=true]
    button.joy-cascader__clear[aria-label="Clear selection"]   sibling of control, same visual spot
  div.joy-cascader__panel ...                  unchanged
```
TreeSelect multiple mode adds modifier `joy-treeselect__field--multiple`: the field becomes the visual box (border, background, radius, padding, focus-within border colour) laid out as flex-wrap `[span.joy-treeselect__tags (tags + button.joy-treeselect__tag-remove)] [control (flex:1, borderless, transparent) ] [clear]`. Single-mode tags (no remove button) may stay inside control.

TimePicker:
```
div.joy-time-picker[--disabled]
  div.joy-input-wrapper.joy-time-picker__trigger[role=combobox]  id/aria-label/aria-labelledby forwarded here; aria-expanded, aria-controls
    span.joy-time-picker__value | span.joy-time-picker__placeholder   (replace nested <input>)
    span.joy-input-wrapper__suffix[aria-hidden=true]
  div.joy-time-picker__panel ...   unchanged
```
CSS for `__field`, `__field--multiple`, `__value`, `__placeholder`, `__trigger` uses var(--joy-*) only.

Behaviour: Enter/Space/click on Clear or tag-remove clears/removes without toggling the popup and focuses the combobox control.

## Waves

- 1a tokens-brand (opus): C1 + C2 CSS, contrast/tokens tests, gen-dart preset list, tokens 0.3.4. verify: `pnpm --dir packages/tokens test`
- 1b native-sdks: regenerate native token files from build, `swift test`, kotlin/swift token tests
- 2 web-components (opus): C2 markup in both twins, TreeSelect.svelte mount fix, happy-dom tests, svelte/react 0.3.4. verify: lane verify_cmd
- 3 storybook-hub (sonnet): F-094 copy + brand.spec 200 check, hub picker demos to C2, axe nested-interactive + aria-input-field-name, token showcase, evidence screenshots
- 4 integrator: publish-contract pins, parity STRUCTURAL_CLASSES if needed, gen-design-md, ideas.md, Gate 1, falsifiers, ship --no-deploy, STOP
