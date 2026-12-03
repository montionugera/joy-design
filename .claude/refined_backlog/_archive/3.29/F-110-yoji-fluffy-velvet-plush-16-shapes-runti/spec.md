---
title: "Yoji fluffy/velvet plush 16 shapes + runtime LUT, joy-mascots/rig export, warm acoustic SFX 51 to 56"
id: F-110
status: refined
from_idea: I-121
---

# Yoji fluffy/velvet plush 16 shapes + runtime LUT, joy-mascots/rig export, warm acoustic SFX 51 to 56

Source briefs (owner-approved, Gate B complete 2026-12-03):
- `/Users/pasitnusso/OpenBot/Shared/briefs/patty-joydesign-yoji-plush-030.md` (TASK-PATTY-JOYDESIGN-YOJI-PLUSH-030)
- `/Users/pasitnusso/OpenBot/Shared/platform/briefs/TASK-DESIGN-YOJI-PLUSH-brief.md` (Umi, TASK-DESIGN-YOJI-PLUSH)
- Geometry + LUT reference: `/Users/pasitnusso/OpenBot/Shared/platform/assets/yoji-fluffy-masters/{fluffy-16-metrics.json,playground.html}`

## Problem

`@montionugera/joy-mascots@0.2.0` YojiRig accepts `finish="plush"` but always renders flat, knows only 5 shapes,
and is usable only through Svelte or React. Companion Web (plain Vite + TS) cannot mount it. joy-quest needs the
owner-approved fluffy plush look in any of 5 colors without 160 pre-baked WebPs, plus 5 warm acoustic UI cues.

## Why now

Owner approved the fluffy set, palettes and SFX on 2026-12-03 (Gate B). Companion Web Wave 3b needs `/rig`.

## Sketch

- 16 shapes (5 existing + circle, pebble, triangle, hexagon, square, diamond, pentagon, ghost, jelly, octopus, star)
  with vector `BODIES` + `FACE_BOXES` (face boxes from fluffy-16-metrics.json).
- `finish="flat|plush"` (default flat, zero raster download), `set="fluffy|velvet"`, `palette="soft|vivid|cozy"`,
  `color` = 5 names or `#hex`. Plush = one golden master per shape tinted at runtime by an inline per-instance SVG
  filter (`feColorMatrix` 0.36R+0.54G+0.10B -> `feComponentTransfer` 5-stop RGB LUT, the playground formula).
  Plush URLs live in a lazy `plush-urls.js`. Image load error falls back to flat.
- `--joy-yoji-set` / `--joy-yoji-palette` CSS custom properties + `setYojiDefaults()` config helper.
- Framework-free `@montionugera/joy-mascots/rig`: `mountYojiRig(container, props) -> { update, destroy }`,
  re-exporting `rigModel` and `createYojiMotion`.
- SwiftUI: 16 shapes generated, 16 x 384px PNG plush masters in `Resources/Plush` (`Bundle.module`), `.plush`
  with the same 5-stop LUT via CoreImage, `.flat` fallback.
- joy-brand sfx 51 -> 56 (`tap`, `card_select`, `card_flip`, `wrong`, `milestone`, source `Original`).

## Acceptance criteria

- [ ] `rigModel` knows 16 shapes; every shape has an M/L/C/Z body path inside 0..100 and the brief's face box.
- [ ] `finish` defaults to `flat` and flat markup is unchanged for the 5 original shapes (Svelte = React = hub).
- [ ] `finish="plush"` renders an `<image>` of the shape's master through a per-instance sRGB filter whose LUT matches the playground formula for every palette x color and for `#hex`.
- [ ] `set="velvet"` uses the velvet master for its 5 shapes and the fluffy master for the other 11.
- [ ] Flat mode imports no plush URL module (lazy `plush-urls.js`); an image load error switches the rig to flat.
- [ ] `--joy-yoji-set` / `--joy-yoji-palette` and `setYojiDefaults()` change set/palette for rigs that omit the prop.
- [ ] `@montionugera/joy-mascots/rig` exports `mountYojiRig`, `rigModel`, `createYojiMotion`; `destroy()` removes DOM, listeners and timers; `decorative` / no label gives `aria-hidden` and no live region.
- [ ] assets: 32 fluffy + 10 velvet WebPs, flat names, `packages/mascots/assets` total <= 4.5 MB.
- [ ] `gen-yoji-swift.mjs --check` passes with 16 shapes; `swift test` passes with `.plush` rendering from `Bundle.module` and `.flat` fallback.
- [ ] joy-brand sfx has 56 cues incl. the 5 `Original` cues; all count locks updated; joy-brand 0.4.0, joy-mascots 0.3.0.
- [ ] consumer-smoke passes incl. a plain Vite + TS consumer of `@montionugera/joy-mascots/rig` from the packed tarball.
- [ ] Light + Dark screenshots (16 shapes, fluffy vs velvet, palettes, 24/64/128 px, reduced motion) saved under `/Users/pasitnusso/OpenBot/Shared/reviews/joy-design-yoji-plush-030/`.
- [ ] Gate 1 (`scripts/precheck.sh`) passes; shipped with `psrw ship --no-deploy`; NOT promoted, NOT published.
