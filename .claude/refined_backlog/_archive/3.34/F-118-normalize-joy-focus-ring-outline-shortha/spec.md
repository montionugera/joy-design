---
title: "Normalize --joy-focus-ring outline shorthand in genres.css + contract test"
id: F-118
status: refined
from_idea: I-129
---

# Normalize --joy-focus-ring outline shorthand in genres.css + contract test

## Problem

All 21 `--joy-focus-ring` declarations in `packages/tokens/dist/genres.css` are a bare hex (`#8a5a00`). Components use `outline: var(--joy-focus-ring)`, so under every genre palette the outline style resolves to `none` and keyboard focus rings vanish. `tokens.css`, `presets.css` and `theme.css` already emit `2px solid <hex>`.

## Why now

Brief TASK-PLATFORM-IMP-W50-04-JOY-TOKENS-FOCUS-RING (IMP-2026-W50-platform-04, approved). WCAG 2.4.7 / 2.4.11 regression.

## Sketch

Wrap the `focus-ring` entry as `2px solid <hex>` at the emission site in `packages/tokens/scripts/genres.mjs` (palette hex stays intact for the contrast tests), rebuild, extend `test/focus-ring.test.js` to cover all four dist stylesheets, bump `@montionugera/joy-tokens` 0.3.2 -> 0.3.3.

## Acceptance criteria

- [ ] Every `--joy-focus-ring` in dist/genres.css is `2px solid <hex>`; genres.css has >= 21 of them
- [ ] focus-ring.test.js asserts every declaration in tokens/presets/theme/genres css is a valid outline shorthand (>= 2px, style, color, never bare hex)
- [ ] packages/tokens tests, publish-contract test, wave-team check-diff and Gate 1 pass
- [ ] packages/tokens/package.json is 0.3.3
