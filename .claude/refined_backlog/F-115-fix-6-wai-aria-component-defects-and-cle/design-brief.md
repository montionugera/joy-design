# Design Brief: F-115 WAI-ARIA 1.2 fixes in six components (`I-126`)

- **Scope:** accessibility semantics and keyboard behaviour only. No markup structure, class, token, spacing or motion change; nothing should look different in either theme.
- **Components:** Cascader, TreeSelect, TimePicker (React twins aligned to Svelte), DateRangePicker (both), Tag (Svelte), Upload (both).
- **Contract (WAI-ARIA 1.2 / WCAG 2.2 AA):**
  - A `role="combobox"` exposes `aria-expanded` and, only while open, `aria-controls` naming the rendered popup id (undefined when closed so axe `aria-valid-attr-value` stays clean).
  - TreeSelect treeitems carry a roving `tabIndex` (0 on the keyboard-focused node, -1 elsewhere), same as the Svelte twin.
  - Readonly picker inputs that open the modal calendar dialog announce `aria-haspopup="dialog"` and `aria-expanded`, same as DatePicker.
  - Custom `role="checkbox"` / `role="button"` elements activated by Space call `preventDefault()` so the page does not scroll (SC 2.1.1, 2.4.3 expectations).
- **Packages:** `@montionugera/joy-react` and `@montionugera/joy-svelte` 0.3.1 -> 0.3.2 (patch: no API change).
- **Gate:** `scripts/parity-check.mjs` WAI-ARIA rules (F-114) with `LEGACY_ARIA_WAIVERS = {}`.
