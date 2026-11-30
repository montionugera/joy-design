# F-104 plan and evidence

Executed through the open-ultracode workflow wf_2e9eaae6-198: gap audit → implement → 3-lens review → one fix round → independent verify (pass).

## Tasks
1. Generate the `JoyDesign` Palette/Colors from tokens.json (341d958f).
2. WCAG gap-fill: Popconfirm focus trap plus Popconfirm/DatePicker keyboard tests (1ed497c2), and a `test:a11y` script (37a2765f).
3. Review fixes: badge gold/bronze contrast, Popconfirm preventScroll, a per-symbol token test, and a React wrap test (d4368815).

## Brief deliverables 1-3 already shipped by F-102 (evidence)
- The shared input focus ring is in the generator: packages/tokens/build.js:495-516 gives .joy-input-number__input and .joy-date-picker__input a `var(--joy-focus-ring)` outline on :focus-visible. `outline: none` only applies on :focus:not(:focus-visible).
- CommandPalette: the input at build.js:962-970 sets outline:none, but its container gets a ring at build.js:954-957 (`.joy-command-palette__search:focus-within { outline: var(--joy-focus-ring); outline-offset:-2px }`).
- Dropdown search: build.js:1414-1432 has a base outline:none, and :focus-visible puts the focus ring back (offset -2px).
- DatePicker and DateRangePicker: outline:none on the inputs (build.js:2128-2133, 2232-2234) is covered by a ring on the :focus-within container (build.js:2124-2127 and the date-range-picker :focus-within rule just above 2232). The ring is suppressed while the calendar overlay has focus.
- InputNumber: outline:none on the inner input (build.js:5083-5086) is covered by `.joy-input-number:focus-within { outline: var(--joy-focus-ring); outline-offset:2px }` at build.js:5062-5066.
- Ring size and contrast come from tokens: build.js:102-105 and 125-127 emit --joy-focus-ring from src/tokens.json:562 (light, `2px solid #856515`) and :882 (dark, `2px solid #dab362`). Computed light: 5.43:1 on #ffffff, 4.9:1 on canvas #f8f3e8. Computed dark: 9.16:1 on #0d1624, 8.73:1 on #111b2b, 7.78:1 on #14253e. All are 2px and at least 3:1.
- The built packages/tokens/dist/theme.css contains the :focus-within ring rules (4 matches) and the --joy-focus-ring values (lines 185 and 338).
- The axe gate exists: apps/storybook-hub/tests/a11y.spec.ts:8 uses tags wcag2a/2aa/21aa/22aa. Lines 17-82 cover Button, Input, Select, Tabs, Dropdown, DatePicker, DatePicker calendar, Modal, Popconfirm, Drawer and CommandPalette. Lines 84-108 run each surface in light and dark and assert no critical or serious violations. Lines 110-131 test the CommandPalette Tab trap and that Escape returns focus.
- The gate is wired in: playwright.config.ts:21 sets testDir ./tests, so a11y.spec.ts is collected. scripts/precheck.sh:135-149 runs `playwright test`, scripts/integration.sh:14 calls precheck.sh, and .github/workflows/ci.yml:174 installs browsers and :194 runs Gate 1 via integration.sh. apps/storybook-hub/package.json:10 has @axe-core/playwright.
- CommandPalette trapFocus + lockBodyScroll + createOpenerTracker + focus restore: packages/svelte/src/lib/CommandPalette.svelte:4-5,73,94,97,103. Covered by packages/svelte/test/dom/a11y-keyboard.test.js:64 'svelte CommandPalette: focus moves in, Tab wraps, scroll locks, Escape closes, focus returns to the opener' and :113 'Escape closes only the topmost dialog'
- DatePicker 2D grid keys: DatePicker.svelte:100-105 calls moveCalendarFocus (calendar-utils.ts:273-296, all 8 keys plus Shift+PageUp/PageDown for year). Covered by a11y-keyboard.test.js:133 (ArrowRight, ArrowUp, End, PageDown, Tab wraps, Escape returns focus to the input). The identical React copy of moveCalendarFocus is tested for every key at packages/react/test/calendar-utils.test.js:81
- DatePicker focus trap and restore: DatePicker.svelte:93 trapFocus(panelEl), :76-79 close() focuses ref, :108-114 panel Escape. Covered by a11y-keyboard.test.js:133 and :266 'month buttons keep one roving stop and reopening focuses the selected day'
- DatePicker Enter on the input opens it: DatePicker.svelte:163-171. Covered by a11y-keyboard.test.js:133. Disabled day can be focused but not picked: a11y-keyboard.test.js:191
- Popconfirm trigger keyboard (Enter), Escape, restore on Escape: Popconfirm.svelte:59-71 (selfTrigger role=button tabindex=0, handleTriggerKeydown), :76-89 openOverlay onClose -> focusTrigger, focus moves to the first button. Covered by a11y-keyboard.test.js:222 'a text-only trigger becomes a keyboard button; Escape closes and returns focus to it' and :255 'a trigger with its own button keeps the wrapper non-interactive'

## Gaps found and their resolution
- **Not confirmed that a fresh token build reproduces dist/theme.css (byte-for-byte check)** — packages/tokens/dist is tracked (git ls-files). This audit was read-only, so build.js was not re-run and its output was not diffed against the committed dist/theme.css. The ring rules do exist in both build.js and dist.
- **No standalone a11y script in package.json (minor, optional)** — apps/storybook-hub/package.json has no test or test:a11y script, so `turbo run test` (package.json:7) skips storybook-hub. The axe gate runs only through precheck.sh, both locally and in CI.
- **Popconfirm focus trap inside the popover** — Popconfirm.svelte never imports or calls trapFocus. Its imports and the open effect at :76-89 only call openOverlay, and openOverlay (overlay-utils.ts:168, Escape at :239) has no Tab handling. Tab can leave role=alertdialog.
- **Popconfirm focus restore on confirm and cancel (and outside click)** — settle() at Popconfirm.svelte:108-112 (used at :142 and :149) calls focusTrigger. No test clicks cancel or confirm, or does an outside pointerdown, and then checks document.activeElement. Only the Escape path is tested at a11y-keyboard.test.js:222.
- **Popconfirm Space on the trigger** — handleTriggerKeydown at Popconfirm.svelte:66-70 handles ' ', but the test at :222 only presses Enter.
- **DatePicker key paths not tested in Svelte: ArrowLeft, ArrowDown, Home, PageUp, Shift+Page, Enter/Space selection on a gridcell, and focus restore after picking** — a11y-keyboard.test.js:133 only exercises ArrowRight, ArrowUp, End and PageDown. Selecting a cell (native button at DatePicker.svelte:298-309, which calls handleSelect -> close -> ref.focus at :127-131) is never driven by Enter or Space. Svelte's calendar-utils.ts has no test of its own, only the identical React copy does.
- **DatePicker Space and Escape on the trigger input** — handleKeyDown at DatePicker.svelte:163-171 handles ' ' (open) and Escape on the input (close). Neither is tested. Escape is only tested from inside the panel.
- **Could not run the tests (and they are not Vitest)** — The suite uses node:test + happy-dom (package.json:27), not Vitest. Running `node --conditions=browser --test test/dom/a11y-keyboard.test.js` in the worktree fails with ERR_MODULE_NOT_FOUND '@happy-dom/global-registrator'. The worktree has no installed deps, and the main checkout's copies differ (older).

All gaps were fixed or shown not to be real in commits 1ed497c2, 37a2765f and d4368815. The brief's "Vitest" means the repo's node:test + happy-dom suite.

## Decisions
- `JoyDesign.Colors.secondary/secondaryHover` → `semantic.dark.accent.active/hover`. The spec gave no mapping.
- `bronze*` / `sand*` are kept as deprecated aliases so source compatibility holds.
