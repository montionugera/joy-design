---
title: "Integrate 3D Fluffy Yoji rig into JoyDesign Swift and joy-mascots"
id: F-123
status: refined
from_idea: I-134
---

# Integrate 3D Fluffy Yoji rig into JoyDesign Swift and joy-mascots

Canonical brief (team_tasks #319, Audy preflight PASS e3387b73): `/Users/pasitnusso/OpenBot/Shared/briefs/TASK-DESIGN-YOJI-3D-RIG-INTEGRATION.md`.
Upstream assets (audited): `/Users/pasitnusso/OpenBot/Shared/learning-companion/fluffy-yoji-3d/` (`YojiFluffy.usdz` 807,604 B, `YojiFluffy.glb` 1,069,604 B, `yoji-fluffy-clips.json`).

## Problem

Fluffy Yoji now exists as an audited 3D rig, but no consumer can load it: `JoyDesign` (SwiftPM) ships only 2D plush rig views, and `@montionugera/joy-mascots` ships only flat `.webp` assets. Also `YojiRigView` attaches `.onTapGesture` even when `interactive == false`, swallowing outer `Button` taps (joy-quest works around it with `.allowsHitTesting(false)`).

## Why now

Upstream asset gate passed (Audy PASS 4ca12c9f, Umi Gate C 8.2/10); joy-quest iOS and web consumers are waiting on a `Bundle.module` / `./3d` entry point.

## Sketch

- Pass 1 `native-sdks`: `Resources/Models/{YojiFluffy.usdz, yoji-fluffy-clips.json}` via `.copy`; `Yoji3DView` (RealityKit on iOS 18/macOS 15, SceneKit fallback), `Yoji3DClipManifest`, `Yoji3DResources`, `Yoji3DFallbackPolicy`; single-timeline clip slicing; tap-guard fix.
- Pass 2 `mascots-media`: `assets-3d/{YojiFluffy.glb, yoji-fluffy-clips.json}`, `src/yoji-3d.{js,d.ts}`, `./3d` export, `0.4.0`.
- Pass 3 `integrator`: root `Package.swift` lockstep, publish-contract test, README.

## Acceptance criteria

- [ ] Root `swift test` and `packages/swift` `swift test` both pass; `YojiFluffy.usdz` + `yoji-fluffy-clips.json` resolve from `Bundle.module` in both layouts.
- [ ] `YojiRigView` no longer attaches `.onTapGesture` when `interactive == false`.
- [ ] `Yoji3DView` compiles for macOS 14+/iOS 17+ (`#available` / `#if canImport` guarded), uses static fallback for `reduceMotion` or size `<= 44pt` (and NaN), and has zero hex/rgb/hsl literals and no `NSColor(`/`UIColor(` calls.
- [ ] `Yoji3DClipManifest.load()` parses fps 30, totalFrames 247, 4 clips; `clipName(for:)` covers all 6 moods.
- [ ] `pnpm --dir packages/mascots test` and `check` pass; `assets/` stays flat `.webp`-only; `assets-3d/` ships `.glb` + clips JSON via `./3d`; version `0.4.0`.
- [ ] `shouldUseYoji3DFallback` boundary: 44 -> true, 45 -> false, reduceMotion -> true.
- [ ] Gate 1 `bash scripts/precheck.sh` passes with 0 errors.
