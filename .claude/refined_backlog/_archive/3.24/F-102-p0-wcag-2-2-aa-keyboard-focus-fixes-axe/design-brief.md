# Design Brief: F-102 P0 WCAG 2.2 AA keyboard/focus fixes + axe-core gate (`I-113`)

- **Source:** approved brief by Umi (UX/UI), `OpenBot/Shared/platform/joy-design-p0-wcag-brief.md`; restated in `spec.md`.
- **Direction:** no new visual language. Every focusable control shows the existing `--joy-focus-ring` (2px solid, contrast-tested in light and dark) as an `outline`, on the control or its `:focus-within` parent; one ring at a time (the picker wrapper drops its ring while focus is inside the calendar).
- **Behaviour:** CommandPalette joins the shared dialog lifecycle (trap, scroll lock, topmost-only Escape, opener restore). DatePicker follows the WAI-ARIA date grid pattern (arrows, Home/End, PageUp/PageDown, Shift+Page = year, roving tabindex, rows inside `role="grid"`). Popconfirm text triggers become `role="button"`. DateRangePicker opens from the keyboard and closes on Escape with focus back on the input.
- **Calendar legibility:** muted days lose `opacity: .45` (were 1.9:1), selected/range days use the defined `--joy-text-on-accent` (the undefined `--joy-accent-contrast` rendered 1.8:1 in dark), Today uses `--joy-text-primary` (accent text was 4.48:1 on the sunken footer), clear buttons are 24px targets (WCAG 2.5.8).
- **Parity:** Svelte 5 and React 19 twins change together; `calendar-utils.ts` stays byte-identical; `scripts/parity-check.mjs` passes.
