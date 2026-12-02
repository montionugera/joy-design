---
title: "Deterministic multi-viewport Playwright visual regression gate"
id: F-109
status: refined
from_idea: I-120
---

# Deterministic multi-viewport Playwright visual regression gate (`IMP-2026-W49-design-01`)

## Problem

Storybook Hub E2E tests verify DOM contracts and accessibility, but lack deterministic pixel-level visual regression snapshots across viewports and themes for core shared primitives. Subtle spacing, radius, color, or layout regressions can slip through.

## Why now

`IMP-2026-W49-design-01` establishes a deterministic visual regression gate across the top 10 shared primitives before expanding further design system changes.

## Sketch

- Add `apps/storybook-hub/tests/visual-regression.spec.ts` using Playwright `toHaveScreenshot` with `animations: 'disabled'`, `maxDiffPixelRatio: 0.01`, and `document.fonts.ready` synchronization.
- Cover top 10 primitives: `Button`, `Input`, `Modal`, `Drawer`, `CommandPalette`, `DatePicker`, `Popconfirm`, `Tabs`, `Table`, `Segmented`.
- Matrix: Mobile (`390×844`) + Desktop (`1440×900`) × Light + Dark themes.
- Commit deterministic baseline PNGs under `apps/storybook-hub/tests/visual-regression.spec.ts-snapshots/`.
- Prove detection via a temporary 2px CSS mutation (fail on mutation, pass on revert) and 2× consecutive deterministic passes.

## Acceptance criteria

- [ ] `apps/storybook-hub/tests/visual-regression.spec.ts` captures deterministic visual diffs (`animations: 'disabled'`, `maxDiffPixelRatio: 0.01`, `document.fonts.ready`) for all 10 primitives (`Button`, `Input`, `Modal`, `Drawer`, `CommandPalette`, `DatePicker`, `Popconfirm`, `Tabs`, `Table`, `Segmented`) across Mobile (`390×844`) + Desktop (`1440×900`) × Light + Dark themes.
- [ ] Baseline PNG snapshots are committed under `apps/storybook-hub/tests/visual-regression.spec.ts-snapshots/`.
- [ ] Two consecutive Playwright runs of `visual-regression.spec.ts` pass 100% deterministically.
- [ ] A temporary 2px CSS mutation causes `visual-regression.spec.ts` to FAIL, and reverting it restores a clean PASS.
- [ ] Gate 1 (`scripts/precheck.sh`) passes cleanly and feature ships via `psrw ship --no-deploy`.
