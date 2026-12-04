---
title: "Fix 6 WAI-ARIA component defects and clear parity waivers"
id: F-115
status: refined
from_idea: I-126
---

# Fix 6 WAI-ARIA component defects and clear parity waivers

Task: TASK-DESIGN-ARIA-PARITY-GATE (team_tasks #101, IMP-2026-W49-design-03), Wave B. Runs after F-114 ships.
Brief: /Users/pasitnusso/OpenBot/Shared/platform/briefs/task-design-aria-parity-gate-wave-b.md

## Problem

Six components ship WAI-ARIA 1.2 / WCAG 2.2 AA defects: React Cascader and TreeSelect comboboxes lack aria-controls; React TreeSelect treeitems never take focus; React TimePicker trigger is role=button, unlike its Svelte twin; DateRangePicker trigger inputs (both) lack aria-haspopup/aria-expanded; Svelte Tag and both Upload draggers let Space scroll the page.

## Why now

F-114 waives exactly these findings; the waivers should not outlive the release.

## Sketch

Match each React twin to its Svelte twin (aria-controls only while open, panel id), bind treeitem tabIndex, add aria-haspopup="dialog"/aria-expanded to DateRangePicker inputs, preventDefault on Space. Unit tests per fix. Bump joy-svelte and joy-react 0.3.1 -> 0.3.2. Integrator clears LEGACY_ARIA_WAIVERS and updates publish-contract.test.mjs.

## Acceptance criteria

- [ ] Cascader/TreeSelect/TimePicker React render `aria-controls` pointing at an existing panel id when open and omit it when closed.
- [ ] TreeSelect React treeitems carry tabIndex 0/-1 and focus moves on ArrowDown/ArrowUp.
- [ ] DateRangePicker trigger inputs (Svelte + React) expose `aria-haspopup="dialog"` and `aria-expanded`.
- [ ] Space keydown on Tag (Svelte) and Upload (Svelte + React) calls preventDefault.
- [ ] Unit tests cover every fix; svelte and react test suites pass.
- [ ] joy-svelte and joy-react are 0.3.2; publish-contract test updated.
- [ ] `LEGACY_ARIA_WAIVERS = {}`; `node scripts/parity-check.mjs` and `--no-waivers` both exit 0 with 0 violations.
- [ ] Gate 1 on ship and Gate 2 (scripts/integration.sh) pass on release/3.32; no promote or publish.
