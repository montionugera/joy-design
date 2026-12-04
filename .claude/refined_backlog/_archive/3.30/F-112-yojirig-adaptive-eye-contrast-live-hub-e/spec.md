---
title: "YojiRig adaptive eye contrast + live Hub eye motion + Hub polish"
id: F-112
status: refined
from_idea: I-123
---

# YojiRig adaptive eye contrast + live Hub eye motion + Hub polish

Source brief (Audy PASS, Umi owner): `/Users/pasitnusso/OpenBot/Shared/platform/briefs/TASK-DESIGN-YOJI-CONTRAST-MOTION-brief.md`

## Problem

- Cream eyes on light bodies (flat honey/lime/coral, soft/cozy plush) read at 1.29:1-2.95:1, failing WCAG 2.2 AA 3:1 graphics contrast.
- Hub Mascots showcase renders static `renderYojiRig()` only; `mountYojiRig` / `createYojiMotion` never run, so eyes never blink or follow the pointer.
- Hub defects: dim `zZz` (`--joy-text-muted`) on dark, `oops` column clipped in the 12x6 matrix at 1280x800, stale `v2.2 OpenDesign Integrated` sidebar subtitle.

## Why now

User reported all three in #design (seq 253-283) and approved the principled fix.

## Sketch

- D1: `rigModel()` returns `eyeTone: "ink" | "cream"` from WCAG luminance of the resolved face mid stop (threshold 0.1993); flat always uses `TINT_STOPS.vivid[color][2]`, plush uses `TINT_STOPS[palette][color][2]`, custom uses `stopsFromHex(custom)[2]`. Class `joy-yoji--eyes-<tone>` + `data-eye-tone` on Svelte/React/`/rig`. CSS for both tones; flat shine 0.45 -> 0.28; zZz stroke -> `--joy-text-secondary`. Swift: generated `eyeTones` map (20 keys), `resolvedFinish`-based lookup, same shine/zZz changes.
- D2: Hub wires `mountYojiRig` for a 128px interactive Playground with labelled controls, live 16-shape strip, 3 live bubble rigs, and a 12x6 matrix animated on hover/focus plus a `Live Motion` toggle (default off, reduced-motion honoured).
- D3: compact 12x6 matrix so `oops` fits at 1280x800; sidebar subtitle `v${releaseVersion} Design System`.
- D4: `@montionugera/joy-mascots` 0.3.0 -> 0.3.1 + publish-contract lock.

## Acceptance criteria

- [ ] `rigModel()` eyeTone gives >= 4.0:1 vs face mid for 5 flat colors (also under `setYojiDefaults({ palette: "cozy" })`), 15 plush combos, and custom `#ffffff #ffea00 #777777 #334155 #000000`.
- [ ] Plush load-error fallback on `cozy/cobalt` switches `data-eye-tone` from `ink` to `cream` (DOM test).
- [ ] Svelte, React and `/rig` markup carry the same `data-eye-tone` and `joy-yoji--eyes-*` class.
- [ ] `scripts/lint-colors.sh` passes; zero `#hex` in `packages/mascots/src/**`.
- [ ] `tokens.json` `*-500` equals `TINT_STOPS.vivid[color][2]` for all 5 colors (test).
- [ ] Swift `eyeTones` has 20 keys in sync with JS; `YojiRigView` resolves via `resolvedFinish`, flat shine 0.28, zZz `textSecondary` (swift test).
- [ ] Hub Playwright: computed eye fill/stroke is rgb(31, 28, 19) for ink and rgb(253, 250, 243) for cream on Joy Classic and Quantum Brutalist dark.
- [ ] Hub Playwright: pointermove moves gaze and pointerdown hops on Playground, sleepy and cheer; thinking ignores pointermove; reduced motion freezes gaze.
- [ ] Hub Playwright at 1280x800: matrix scrollWidth <= clientWidth+1, `oops` th not clipped, th right edge inside container.
- [ ] Sidebar subtitle equals `v${last_promoted_version} Design System`.
- [ ] axe 0 critical/serious; 10 primitive visual-regression baselines 0 diff.
- [ ] `@montionugera/joy-mascots` is 0.3.1 and `publish-contract.test.mjs` locks `0.3.1`.
