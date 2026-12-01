---
title: "Wave 1A polish: overlay inputs use border-strong, Honey buttons 12px tactile radius, 48px mobile CTA floor, SegmentedControl sunken-track polish"
id: F-107
status: refined
from_idea: I-118
---

# Wave 1A polish (Umi's locked design calls, 2026-12-01)

Design source: `/Users/pasitnusso/OpenBot/Shared/platform/joy-design-modernize-wave1-spec.md` §2; F-103 report `/Users/pasitnusso/OpenBot/Shared/platform/briefs/F-103-wave1a-report.md`.

## Problem

- Dark `--joy-border-default` (navy.400) on the navy.500 overlay is 2.79:1, under the WCAG 2.2 AA 3:1 non-text floor for input borders inside Modal/Drawer/Popconfirm/CommandPalette.
- Honey buttons still use 9999px pill; 2-line mobile labels look awkward.
- No 48px floor on primary mobile CTAs; SegmentedControl (EN | ไทย switcher) lacks a unified sunken track + sliding thumb.

## Why now

Umi locked these calls; consumer migrations (Wave 2-4) start from 0.3.1.

## Sketch

- Inside overlay surfaces (light + dark), form control borders (Input, Textarea, Select, Combobox, NumberInput, DatePicker, Checkbox/Radio box) use `--joy-border-strong`; do NOT change `--joy-border-default` globally.
- Honey genre buttons use `--joy-radius-control-tactile` (12px); 9999px pill stays only on compact chips/badges/tags.
- Coarse pointer / mobile: primary CTAs (`.joy-button--solid` lg/primary, sticky footer actions) `min-height: 48px`; all coarse-pointer controls >= 44x44.
- SegmentedControl: single sunken track (`surface-sunken`, inset border), raised thumb that slides between options with `--joy-duration-overlay` / `--joy-ease-overlay`, no motion under reduced motion; keyboard (arrow keys, roving tabindex) and `role="radiogroup"` semantics kept; svelte + react parity.
- Bump joy-tokens, joy-svelte, joy-react to 0.3.1.

## Acceptance criteria

- [ ] A test computes contrast of the border used by inputs inside a dark overlay against `--joy-surface-overlay` and asserts >= 3:1 (and light theme >= 3:1); `--joy-border-default` value unchanged.
- [ ] Honey `.joy-button` (solid, outline, ghost) border-radius resolves to `--joy-radius-control-tactile` (12px); chips/badges keep 9999px; tests cover both.
- [ ] Under `(pointer: coarse)` primary CTAs have `min-height: 48px`, other interactive controls >= 44px; tested.
- [ ] SegmentedControl renders a sunken track and a sliding thumb in svelte and react with identical markup classes; arrow-key navigation and radiogroup roles tested; reduced motion disables the slide.
- [ ] Versions: joy-tokens, joy-svelte, joy-react = 0.3.1 and publish-contract tests updated.
- [ ] `pnpm build`, `pnpm test`, `apps/storybook-hub` `a11y.spec.ts` pass.
