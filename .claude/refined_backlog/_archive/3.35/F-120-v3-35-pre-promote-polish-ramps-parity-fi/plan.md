# F-120 plan (wave-team, single-worktree, lanes parallel on disjoint files)

Goal (verbatim, Umi Gate C PASS WITH NOTES): Execute ONE clean pre-promote polish feature fixing 5 items before Audy §4 Result Audit: (1) port F-119 keys into ramps.mjs and restore strict ramps parity test; (2) light colorblind fin-down #b84200 -> #a63a00 + >=4.5:1 across all 8 presets; (3) colorblind ancestor-of-dark selector + light reset; (4) TimePicker trigger becomes <button type="button" role="combobox"> so <label for> associates; (5) hub fin labels (U+2212, nowrap, tabular-nums) + re-capture linear-palette evidence. Then gen-design-md, 0.3.4 drift guard, Gate 1, ship --no-deploy, STOP before promote.

## Frozen contract C3 (TimePicker trigger)
`<button type="button" class="joy-input-wrapper joy-time-picker__trigger" role="combobox" id aria-label aria-labelledby aria-expanded aria-controls aria-haspopup="listbox" disabled?>` containing `span.joy-time-picker__value|__placeholder` + `span.joy-input-wrapper__suffix[aria-hidden]`. Disabled uses native `disabled` (plus existing aria-disabled if kept). tokens lane owns the button reset CSS in build.js (appearance none, border 0, background transparent, padding 0, margin 0, font/color inherit, text-align left, width 100%; rounded focus ring unchanged).

## Lanes
- tokens-brand (opus): items 1, 2, 3, C3 CSS. verify `pnpm --dir packages/tokens test`, lint-colors.
- web-components (sonnet): item 4 markup + tests in both twins.
- integrator/hub (orchestrator inline): item 5, ideas.md, gen-design-md, version re-stamp, Gate 1, ship.
