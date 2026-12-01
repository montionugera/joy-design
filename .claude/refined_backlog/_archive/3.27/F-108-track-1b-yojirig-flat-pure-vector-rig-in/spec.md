---
title: "Track 1B: YojiRig flat pure-vector rig in joy-mascots 0.2.0 (5 shapes, 5 token colors, 12 eye presets, blink/gaze/mood engine, Svelte/React parity, SwiftUI YojiRigView)"
id: F-108
status: refined
from_idea: I-119
---

# Track 1B: `<YojiRig />` in `@montionugera/joy-mascots@0.2.0`

Design source (Umi, locked): `/Users/pasitnusso/OpenBot/Shared/platform/joy-design-modernize-wave1-spec.md` §3 (3.1-3.4). Engineering constraints: F-103 report section "Constraints for Track 1B" in `/Users/pasitnusso/OpenBot/Shared/platform/briefs/F-103-wave1a-report.md`.

## Problem

Yoji is a static raster with a fixed SVG blink; products need many expressions, natural blinking, gaze and mood changes, crisp at 24px-4K, on Web and iOS.

## Why now

Wave 3 (joy-quest) and joy-companion depend on it; `flat` mode needs no art assets.

## Sketch

- New layered rig: Layer 1 eyeless body (`finish="flat"` pure vector, gradient + rim light); Layer 2 vector eyes in normalized 0..1 coords; Layer 3 optional accessory (ThinkingDots bubble, zZ, sparkles).
- `finish="plush"` accepted in the API but falls back to `flat` until @3x bases exist (documented).
- Props per spec §3.4: shape, finish, color, mood, eyes, size (24-256, default 64), interactive, showBubble, label (empty = decorative, `aria-hidden`).
- Shared pure timing helper (blink 3.2-5.8s random + ~20% double blink 180ms gap, 140ms close; gaze ±3.5px pointer follow / 4-6s ambient saccade; mood morph 180ms) used by svelte + react, byte-identical like F-103's `overlay-motion.ts`, with an injectable RNG/clock for tests.
- Thinking = up-right glance 15-20°, hold ~1.2s, alternate up-left, 85% eye height, 3° tilt; never a circular eye-roll.
- Colors honey/cobalt/violet/lime/coral come from `packages/tokens` (add mascot color tokens in ramps.mjs if missing); no hex literals in components (lint-colors clean).
- ThinkingDots bubble reuses `.joy-thinking-dots` markup/classes inside joy-mascots CSS; no dependency on joy-svelte/joy-react.
- Existing `<Mascot />` (7 mascots) unchanged.
- SwiftUI `YojiRigView` in packages/swift (Canvas/Shape), same props, tokens from generated JoyTokens, reduced motion via `accessibilityReduceMotion`.

## Acceptance criteria

- [x] `YojiRig` exported from joy-mascots svelte entry and `./react`; added to `files` + `exports`; version 0.2.0; `publish-contract.test.mjs` updated.
- [x] 5 shapes x 5 colors x 12 eye presets x 6 moods render (SSR tests) with no hex literals in component code; lint-colors passes.
- [x] Svelte and React YojiRig produce identical markup classes and aria for the same props (twin-markup test).
- [x] Timing helper tests: blink interval within 3.2-5.8s, double-blink probability path, thinking glance direction up-right/up-left only, gaze clamped to ±3.5px; reduced motion disables blink/gaze/bounce (DOM test with matchMedia override).
- [x] `label` empty -> decorative `aria-hidden="true"`; non-empty -> `role="img"` + `aria-label`; bubble uses `role="status"`.
- [x] Existing `<Mascot />` tests unchanged and passing.
- [x] SwiftUI `YojiRigView` builds and has `swift test` coverage for props/reduced motion.
- [x] Storybook hub cell showing 12 eyes x 6 moods grid passes `a11y.spec.ts`.
- [x] `pnpm build`, `pnpm test`, `swift test` pass.
