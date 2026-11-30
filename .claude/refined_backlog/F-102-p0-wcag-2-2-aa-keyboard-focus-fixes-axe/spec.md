---
title: "P0 WCAG 2.2 AA keyboard/focus fixes + axe-core gate"
id: F-102
status: refined
from_idea: I-113
---

# P0 WCAG 2.2 AA keyboard/focus fixes + axe-core gate

Source: approved brief `OpenBot/Shared/platform/joy-design-p0-wcag-brief.md` (owner: Umi, UX/UI).

## Problem

CommandPalette and DatePicker overlays do not trap focus or restore it on close; DatePicker grid lacks
WAI-ARIA arrow-key navigation; Popconfirm/React overlay triggers use clickable divs; several inputs use a
bare `outline: none` with no >=2px focus ring; no automated axe-core gate exists.

## Goal

Fix all verified P0 WCAG 2.2 AA keyboard, focus-management, focus-ring, and automated accessibility-gate gaps in `joy-design`, keeping 100/100 Svelte 5 ↔ React 19 parity.

## Scope (5 Concrete Fixes)

1. **`CommandPalette` focus trap, scroll lock, and opener focus restoration (Svelte + React):**
   - `packages/svelte/src/lib/CommandPalette.svelte`: wire `trapFocus`, `lockBodyScroll`, `registerDialog`, and `createOpenerTracker` (matching `Modal.svelte` / `Drawer.svelte`).
   - `packages/react/src/CommandPalette.tsx`: wire `useDialog` (matching `Modal.tsx` / `Drawer.tsx`).
   - Verify `Tab` stays inside the palette, `Escape` closes only the topmost dialog, and closing restores focus to the trigger element.

2. **`DatePicker` 2D arrow-key calendar grid navigation + focus trap (Svelte + React):**
   - `packages/svelte/src/lib/DatePicker.svelte` & `packages/react/src/DatePicker.tsx`: implement WAI-ARIA Date Picker Grid keyboard navigation (`ArrowLeft`/`ArrowRight` ±1 day, `ArrowUp`/`ArrowDown` ±7 days, `Home`/`End` week start/end, `PageUp`/`PageDown` month) plus focus trap and focus restoration on close.

3. **`Popconfirm` & React overlay keyboard handlers (Svelte + React):**
   - `packages/svelte/src/lib/Popconfirm.svelte` & `packages/react/src/Popconfirm.tsx`: ensure trigger wrapper is keyboard-accessible (`Enter`/`Space` or semantic button), closes on `Escape`, and restores focus to the trigger on close.
   - `packages/react/src/Modal.tsx`, `Drawer.tsx`, `DateRangePicker.tsx`, `ImagePreview.tsx`: eliminate clickable `<div>` triggers/backdrops without proper keyboard/role semantics (keep `role="presentation"` on mouse-only backdrops where `Escape` handles keyboard dismissal, and ensure interactive wrappers are semantic or handle `Enter`/`Space`).

4. **WCAG 2.2 AA focus rings in `packages/tokens/build.js` → `dist/theme.css`:**
   - Fix bare `outline: none` rules that lack a ≥2px, ≥3:1 contrast focus ring:
     - `.joy-command-palette__input` (`theme.css` ~L9956) — add a crisp `:focus-within` ring on `.joy-command-palette__search` (or `:focus-visible` on the input).
     - `.joy-dropdown__search` (`theme.css` ~L2486) and sibling search/control inputs (`L2714`, `L7213`, `L9143`) — add `var(--joy-focus-ring)` / 2px high-contrast ring instead of a 1px border-color-only change.
     - Verify `.joy-date-picker__input`, `.joy-date-range-picker__input`, and `.joy-input-number__input` parents show a ≥2px `:focus-within` ring in both light and dark themes.
   - Re-run `pnpm --filter @montionugera/joy-tokens build` and `test` (`contrast.test.js` must stay green).

5. **Automated `@axe-core/playwright` spec in `apps/storybook-hub`:**
   - Add `@axe-core/playwright` to `apps/storybook-hub/package.json` and create `apps/storybook-hub/tests/a11y.spec.ts` scanning key rendered surfaces (`CommandPalette`, `DatePicker`, `Popconfirm`, `Modal`, `Drawer`, `Dropdown`, `Tabs`, `Select`, `Button`, `Input`) with `withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])` across light + dark themes and desktop + phone viewports.
   - Assert zero `critical` or `serious` violations.

## Execution & Verification Steps
1. Capture idea via `psrw idea` → refine (`psrw refine`) → claim (`psrw claim`) to get an isolated feature worktree.
2. Implement all 5 fixes with unit/DOM tests in `packages/svelte/test`, `packages/react/test`, `packages/tokens/test`, and `apps/storybook-hub/tests/a11y.spec.ts`.
3. Run full local verification (`pnpm build`, `pnpm test`, `pnpm check`, and `a11y.spec.ts` in `apps/storybook-hub`).
4. Run `psrw ship` (Gate 1) to merge cleanly into `release/3.24`. **STOP before `psrw promote`.**
5. Output a concise final report with: feature ID, branch/commit hash, test & axe-core results, and any follow-ups.


## Acceptance criteria

- [ ] CommandPalette (Svelte + React): Tab stays inside, Escape closes topmost dialog only, focus returns to opener, body scroll locked while open.
- [ ] DatePicker (Svelte + React): Arrow keys +-1/+-7 days, Home/End week bounds, PageUp/PageDown month; focus trap + restore on close.
- [ ] Popconfirm (Svelte + React): trigger keyboard-operable, Escape closes, focus returns to trigger.
- [ ] React Modal/Drawer/DateRangePicker/ImagePreview: no clickable div without role/keyboard semantics.
- [ ] theme.css: command-palette, dropdown search and sibling inputs show a >=2px focus ring; tokens contrast test green.
- [ ] apps/storybook-hub/tests/a11y.spec.ts: zero critical/serious axe violations (wcag2a/2aa/21aa/22aa) for the listed surfaces, light+dark, desktop+phone.
