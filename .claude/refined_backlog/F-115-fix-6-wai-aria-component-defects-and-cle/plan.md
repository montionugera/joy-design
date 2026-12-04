# Fix 6 WAI-ARIA component defects and clear parity waivers Implementation Plan

Source brief: /Users/pasitnusso/OpenBot/Shared/platform/briefs/task-design-aria-parity-gate-wave-b.md (Wave B; runs after F-114 shipped on release/3.32).

1. web-components lane (packages/ only):
   - React Cascader, TreeSelect, TimePicker: `panelId = ${useId()}-panel`, `aria-controls={open ? panelId : undefined}`, panel `id={panelId}`; TimePicker trigger `role="combobox"`.
   - React TreeSelect: treeitem `tabIndex={node.key === focusedKey ? 0 : -1}`.
   - DateRangePicker (Svelte + React): both inputs `aria-haspopup="dialog"` + `aria-expanded={isOpen}` (as DatePicker).
   - Tag.svelte, Upload (Svelte + React): Space/Enter handler calls `e.preventDefault()`.
   - DOM tests: `packages/react/test/dom/aria-parity.test.js` (5), `packages/svelte/test/dom/aria-parity.test.js` (4); each fails on the pre-fix code.
   - joy-react, joy-svelte 0.3.1 -> 0.3.2.
   - Verify: `pnpm --dir packages/svelte test && pnpm --dir packages/react test && node scripts/parity-check.mjs --no-waivers` (0 violations).
2. integrator lane: `LEGACY_ARIA_WAIVERS = {}`; `scripts/test/publish-contract.test.mjs` locks 0.3.2; README parity note.
3. Gate 1 via `psrw ship --no-deploy`; Gate 2 (`scripts/integration.sh`) in `_release`. HOLD: no promote, no publish (Audy §4 Result Check).
