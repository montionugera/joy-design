---
title: "Slice 2: packaging drift guards, consumer smoke barrel checks, parity hardening, version bumps"
id: F-117
status: refined
from_idea: I-128
---

# Slice 2: packaging drift guards, consumer smoke barrel checks, parity hardening, version bumps

Task: TASK-PLATFORM-JOY-DESIGN-333-PACKAGING-AND-A11Y (#143), Slice 2.
Brief: /Users/pasitnusso/OpenBot/Shared/platform/briefs/TASK-PLATFORM-JOY-DESIGN-333-slice2-brief.md
Preflight: Audy §4 PASS WITH NOTES (msg f3244c15).

## Problem

- `joy-icons@0.3.0` (e4951cf3) shipped source changes without a version bump; the publish contract test only checks the `PUBLISHED` table, and CI's shallow checkout hides history.
- `consumer-smoke.sh` imports the barrels with `import *`, which Rollup/Vite tree-shake away (`sideEffects: false`), so a broken barrel export can pass.
- `parity-check.mjs` `namedBody` truncates on braces inside strings, and unknown names in `LEGACY_ARIA_WAIVERS` are skipped silently.
- Slice 1 (F-116) and the icons fix are unreleased: package versions must move.

## Why now

Slice 1 is on release/3.33; the release cannot publish `packages-v0.3.3` until versions and the guards land.

## Sketch

Integrator lane only (scripts/**, .github/**, package.json versions). No component source edits.

## Acceptance criteria

- [ ] `ci.yml` Build & Check checkout uses `fetch-depth: 0`.
- [ ] `publish-contract.test.mjs` `PUBLISHED` = tokens 0.3.2, icons 0.3.1, react 0.3.3, svelte 0.3.3 (brand 0.4.0, mascots 0.3.2 unchanged) and package.json versions match.
- [ ] Drift guard fails closed on a shallow clone, finds each of the 6 packages' last real JSON `version` change via `git log -G`, and fails when shipped-source commits are newer; a negative test proves an unbumped source change FAILs.
- [ ] `consumer-smoke.sh` asserts `Object.keys(barrel).length > 0` for React and Svelte, renders `SoundTile` + `SoundController` in both SSR checks and `App.tsx`, and asserts packed svelte/react deps on joy-icons/joy-tokens equal the workspace versions.
- [ ] `parity-check.mjs` `namedBody` handles braces in strings and unknown `LEGACY_ARIA_WAIVERS` names fail loudly, with regression tests in `parity-check.test.mjs`.
- [ ] Gate 1 (`scripts/precheck.sh`), Gate 2 (`scripts/integration.sh`) and `consumer-smoke.sh` pass with a clean `git status` afterwards.
