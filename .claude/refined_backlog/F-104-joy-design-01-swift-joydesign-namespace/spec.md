---
title: "JOY-DESIGN-01 Swift JoyDesign namespace from tokens.json + F-102 WCAG gap-fill"
id: F-104
status: refined
from_idea: I-115
---

# JOY-DESIGN-01 Swift JoyDesign namespace from tokens.json + F-102 WCAG gap-fill

Source: user-approved Ultracode brief `OpenBot/Shared/platform/brief-joy-design-wcag-swift-ultracode.md` (owner: Umi, 2026-12-01).
Audits: `OpenBot/Shared/platform/design-system-ux-audit-2026-11-30.md`, `OpenBot/Shared/audits/joy-companion-ux-audit-2026-11-30.md`.

## Problem

1. `packages/tokens/scripts/gen-swift-tokens.mjs` hardcodes the whole `JoyDesign` namespace (`Palette`, `Colors`) instead of
   reading `src/tokens.json`. `JoyDesign.Palette.gold500 = 0xFFD700` (pure "web gold") is off-brand: the canonical gold ramp is
   `color.gold.*` (`gold.500 = #a5802b`, dark accent `gold.300 = #dab362`). `navy900..500`, `bronze*`, `sand*` and status colours
   in that block are also not sourced from `tokens.json`. `test/swift-tokens.test.js` even asserts the off-brand `0xFFD700`.
2. The same brief's deliverables 1-3 (CommandPalette/DatePicker/Popconfirm keyboard + focus, focus rings, axe gate) were largely
   shipped in F-102 (release 3.24). This feature only fills verified gaps between the brief and F-102; it must not redo shipped work.

## Why now

joy-companion (macOS/iOS) renders `JoyDesign.Colors.primary` as #FFD700 — visible brand drift flagged P0 in the 2026-11-30 audit.

## Sketch

- Generator emits `JoyDesign.Palette` / `JoyDesign.Colors` from `tokens.json` via the existing `resolveRef` / `toSwiftColor`.
  The namespace is the dark (navy) surface, so `Colors.*` map to `semantic.dark.*`:
  background=surface.canvas, surface=surface.card, surfaceVariant=surface.raised, well=surface.sunken,
  primary=accent.default, primaryHover=accent.hover, primaryPressed=accent.active, onPrimary=text.on-accent,
  textPrimary/Secondary/Muted/Disabled=text.*, border=border.default, borderStrong=border.strong, focusRing=border.focus,
  success/danger/warn/info=status.*-fg. `Palette.navyNNN` / `goldNNN` = the `color.navy` / `color.gold` ramp steps.
- Keep every existing public symbol name (source compatibility for Swift consumers). Names with no canonical source
  (`bronze*`, `sand*`) become `@available(*, deprecated, message:)` aliases of the nearest canonical token.
- Gap-fill (only where the audit phase proves a gap vs the brief): DatePicker Enter/Space/Escape + focus restore tests,
  focus-ring fix living in `packages/tokens/build.js` (source) not only `dist/theme.css`, `.joy-date-range-picker__input` /
  `.joy-input-number__input` rings, axe suite covering CommandPalette, DatePicker, Popconfirm, Button, Input, Modal, Drawer in
  light + dark, wired into the repo test/precheck flow.

## Acceptance criteria

- [ ] `JoyTokens.g.swift` contains no `0xFFD700`, `0xFFE24D`, `0xE6C200`; the `JoyDesign` enum has no hex literal that is not generated from `tokens.json`.
- [ ] `JoyDesign.Colors.primary` == generated `semantic.dark.accent.default` (gold.300 `0xDAB362`); `focusRing` == `semantic.dark.border.focus`.
- [ ] `JoyDesign.Palette.gold400/500/600` equal `color.gold.400/500/600` from `tokens.json`; navy steps equal `color.navy.*`.
- [ ] All existing `JoyDesign.Palette` / `JoyDesign.Colors` symbol names still compile (deprecated aliases allowed).
- [ ] `node scripts/gen-swift-tokens.mjs --check` passes; `test/swift-tokens.test.js` asserts canonical values (and the absence of `0xFFD700`); `swift build` + `swift test` in `packages/swift` pass.
- [ ] Every brief deliverable 1-3 item is either evidenced as already shipped by F-102 (file:line + passing test) or fixed here with a Vitest/axe test.
- [ ] DatePicker (Svelte): Enter/Space selects the focused day, Escape closes and restores focus to the trigger input — covered by Vitest.
- [ ] Focus-ring rules for `.joy-command-palette__input`, `.joy-dropdown__search`, `.joy-date-picker__input`, `.joy-date-range-picker__input`, `.joy-input-number__input` come from `packages/tokens/build.js`, survive a token rebuild, and are >=2px with >=3:1 contrast in light and dark.
- [ ] `apps/storybook-hub/tests/a11y.spec.ts` covers CommandPalette, DatePicker, Popconfirm, Button, Input, Modal, Drawer in light + dark with 0 critical/serious violations and runs from the repo's test/precheck flow.
- [ ] Gate 1 (`psrw ship`) green with `PSRW_GATE_SLOTS=2`.
