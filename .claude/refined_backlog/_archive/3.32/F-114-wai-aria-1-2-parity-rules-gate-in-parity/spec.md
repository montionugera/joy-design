---
title: "WAI-ARIA 1.2 parity rules gate in parity-check.mjs"
id: F-114
status: refined
from_idea: I-125
---

# WAI-ARIA 1.2 parity rules gate in parity-check.mjs

Task: TASK-DESIGN-ARIA-PARITY-GATE (team_tasks #101, IMP-2026-W49-design-03), Wave A.
Brief: /Users/pasitnusso/OpenBot/Shared/platform/briefs/task-design-aria-parity-gate-wave-a.md
Source RSI: RSI-2026-W49-umi-01 (a11y_parity_audit.py).

## Problem

`scripts/parity-check.mjs` checks classes, props and handler casing across the Svelte/React twins but has zero ARIA or keyboard checks, so 6 real WAI-ARIA 1.2 defects (Cascader, TreeSelect, TimePicker, DateRangePicker, Tag, Upload; 13 findings) pass Gate 1.

## Why now

The RSI proved 6/6 recall, 0/95 FP, 8/8 mutation recall. Locking the rules into Gate 1 stops new regressions before Wave B fixes the legacy defects.

## Sketch

Port the balanced-quote/brace scanner and 5 rules (ARIA_COMBOBOX_CONTROLS, ARIA_DIALOG_TRIGGER_STATE, ARIA_TREEITEM_FOCUS_BINDING, KEYBOARD_SPACE_PREVENT_DEFAULT, CROSS_FRAMEWORK_ARIA_PARITY) into parity-check.mjs. Per-(component, framework, rule) waiver map `LEGACY_ARIA_WAIVERS` covering only the 13 known findings; `--no-waivers` flag; stale waivers fail closed. scripts/ only, zero packages/apps edits.

## Acceptance criteria

- [ ] `node --test scripts/test/parity-check.test.mjs` passes with synthetic fixtures for all 5 rules, mutations M1–M8 (incl. 3-level nested braces), clean decoys (Modal, Drawer, CommandPalette, Mentions), `--no-waivers`, and stale-waiver fail-closed.
- [ ] `node scripts/parity-check.mjs` exits 0 on release/3.32 with the waivers applied.
- [ ] `node scripts/parity-check.mjs --no-waivers` exits 1 reporting exactly 13 findings across the 6 legacy components and 0 elsewhere.
- [ ] ARIA checks honour `--side` and `--json`.
- [ ] No live 13-count is hardcoded in a permanent unit test.
- [ ] Zero edits under packages/ or apps/; Gate 1 passes on ship.
