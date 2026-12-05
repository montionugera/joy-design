---
title: "Slice 1: component a11y, TreeSelect effect loops, dark select chevron"
id: F-116
status: refined
from_idea: I-127
---

# Slice 1: component a11y, TreeSelect effect loops, dark select chevron

Task: TASK-PLATFORM-JOY-DESIGN-333-PACKAGING-AND-A11Y (#143), Slice 1.
Brief: /Users/pasitnusso/OpenBot/Shared/platform/briefs/TASK-PLATFORM-JOY-DESIGN-333-slice1-brief.md
Preflight: Audy §4 PASS WITH NOTES (msg f3244c15).

## Problem

- Native `.joy-select` chevron is an SVG data URL with `stroke="currentColor"`, which renders black in a background-image and is illegible on dark themes.
- Svelte `TreeSelect` has two `$effect` loops (`treeDefaultExpandAll` on flat data; search-expand reading and writing `expandedKeys`) that throw `effect_update_depth_exceeded`.
- `DatePicker` (Svelte + React) wrapper keydown calls `preventDefault()` on Enter/Space bubbling from the Clear button, so keyboard Clear is dead.
- `TimePicker`, `Cascader`, `TreeSelect` combobox triggers lack an accessible name; `TimePicker`/`Cascader` listbox wrappers violate `aria-required-children`.

## Why now

Slice 2 (QA/publish guards + version bumps) ships on top of release/3.33 and needs these fixes landed first.

## Sketch

Three MECE wave-team lanes: tokens-brand (chevron var per theme block, rebuild dist), web-components (Svelte/React fixes + tests, parity kept), storybook-hub (axe-core live tests + light/dark visual check). Zero edits to scripts/** or .github/**; no package.json version bumps.

## Acceptance criteria

- [ ] `.joy-select` chevron uses `var(--joy-select-chevron-svg)` defined per theme/genre block from tokens.json; `bash scripts/lint-colors.sh` passes; `packages/tokens/dist` rebuilt and committed with a clean `git status` after rebuild.
- [ ] Svelte TreeSelect mounts with `treeDefaultExpandAll` on flat data and expands on search with zero `effect_update_depth_exceeded` errors (DOM unit test).
- [ ] Enter and Space on the DatePicker Clear button clear the date in both Svelte and React (unit tests in both).
- [ ] TimePicker, Cascader, TreeSelect comboboxes have an accessible name; listbox children are valid; axe `aria-input-field-name` and `aria-required-children` = 0.
- [ ] Storybook hub axe tests for TimePicker, Cascader, TreeSelect, DatePicker report 0 critical/serious violations; light + dark chevron check passes.
- [ ] `node scripts/parity-check.mjs` passes; Gate 1 (`scripts/precheck.sh`) and Gate 2 (`scripts/integration.sh`) pass.
- [ ] Zero diffs under scripts/** and .github/**; zero package.json version changes.
