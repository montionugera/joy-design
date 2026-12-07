---
title: "v3.35 pre-promote polish: ramps parity, fin-down lock, colorblind ancestor, TimePicker button, hub labels"
id: F-120
status: refined
from_idea: I-131
---

# v3.35 pre-promote polish (Umi Gate C PASS WITH NOTES follow-up to F-119)

## Problem

F-119 left five notes before Audy §4 Result Audit: (1) `ramps.mjs` does not generate the F-119 keys and `ramps.test.js` skips them; (2) light colorblind fin-down `#b84200` is 4.24:1 on clay-court sunken; (3) `data-fin-mode="colorblind"` on an ancestor of `[data-theme="dark"]` is ignored; (4) Svelte FormItem `<label for>` no longer targets the TimePicker (trigger is a div); (5) hub fin sample labels use ASCII hyphen and wrap at 1280.

## Why now

Umi Gate C returned PASS WITH NOTES (Linear light and unlocked dark tokens approved); these must land on release/3.35 before promote.

## Sketch

Tokens lane: port border-alpha, fin, fin-colorblind (fin-down light `#a63a00`) and preset.linear into ramps.mjs, regenerate tokens.json + native SDKs, restore strict `deepStrictEqual(committed, generateAllTokens())`; colorblind contrast >= 4.5:1 across all 8 presets; add `[data-fin-mode="colorblind"] [data-theme="dark"]` and a light reset `[data-fin-mode="colorblind"] [data-theme="light"]`, updating test parsers; button reset CSS for `.joy-time-picker__trigger`.
Web-components lane: TimePicker trigger becomes `<button type="button" id role="combobox">` in both twins; `<label for>` tests.
Hub lane: signed labels with U+2212, nowrap + tabular-nums on swatch `<strong>`; re-capture linear-palette evidence.
Integrator: ideas.md deferrals removed, gen-design-md, 0.3.4 re-stamp after final source change, Gate 1, ship --no-deploy, stop before promote.

## Acceptance criteria

- [ ] `packages/tokens/test/ramps.test.js` asserts `deepStrictEqual(committed, generateAllTokens())` with no exclusions; `node packages/tokens/scripts/ramps.mjs` leaves tokens.json unchanged
- [ ] Light colorblind fin-down is `#a63a00`; contrast tests assert every colorblind and default fin fg >= 4.5:1 on its -bg and on canvas/card/sunken of all 8 presets (light and dark), clay-court included
- [ ] theme.css/tokens.css contain a `[data-fin-mode="colorblind"] [data-theme="dark"]` rule with the dark colorblind values; tokens.test.js asserts it; existing dark-block parsers still pass. Amended 2026-12-07 (owner decision after falsifier VETO): NO `[data-fin-mode="colorblind"] [data-theme="light"]` reset, because a nested light region keeps its dark ancestor's surfaces and light fin values there measure 2.47-2.66:1; tests assert the rule is absent
- [ ] TimePicker trigger is a `<button type="button" role="combobox">` carrying id/aria props in both twins; `<label for={id}>` resolves to it (happy-dom `label.control` / click test, both twins); visual style and rounded focus ring unchanged; parity-check and hub axe pass
- [ ] Hub fin samples read `DOWN −1.24%`, `SHORT −1.24%`, `FLAT 0.00%` (U+2212) and stay on one line at 1280; `linear-palette-{light,dark}-{390,1280}.png` re-captured in `_release/.claude/evidence/3.35/`; 40/40 visual-regression baselines unchanged
- [ ] The three F-119 deferrals (ramps drift, colorblind ancestor, FormItem label) are removed from ideas.md; gen-design-md --check, publish-contract drift guard (0.3.4) and Gate 1 pass; landed on release/3.35 via ship --no-deploy, not promoted
