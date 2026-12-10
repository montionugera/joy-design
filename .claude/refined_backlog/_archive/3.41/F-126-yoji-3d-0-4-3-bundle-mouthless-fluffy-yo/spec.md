---
title: "Yoji 3D 0.4.3: bundle mouthless Fluffy Yoji rig"
id: F-126
status: refined
from_idea: I-137
---

# Yoji 3D 0.4.3: bundle mouthless Fluffy Yoji rig

Canonical brief: `/Users/pasitnusso/OpenBot/Shared/briefs/TASK-DESIGN-YOJI-3D-V043-MOUTHLESS.md`.
Source: asset-studio release/1.23 @ 8da468d1 (F-124), Umi Gate C 9.4/10 Clean Technical Pass, 9.3/10 Expression Readability, GO.

## Problem

The bundled Fluffy Yoji 3D rig still has a mouth (`mat_yoji_mouth_inner` + 4 `mouth_*` morph targets). The owner's standing rule is 100% mouthless Yoji: eyes and blush only.

## Sketch

Asset swap only; clip names, frames 0..246, 30 fps and crossfade [0.2, 0.25] are unchanged, so no runtime code changes.
- Lane `mascots-media` (`packages/mascots/**`): replace `assets-3d/YojiFluffy.glb` and `assets-3d/yoji-fluffy-clips.json`; add a mouthless regression test; update PROVENANCE.md §5 (10,336 tris, 7 joints, 6 morph targets, F-124, Gate C 9.4 GO).
- Lane `native-sdks` (`packages/swift/**`): replace `YojiFluffy.usdz`, `yoji-fluffy-clips.json` and the 4 static PNGs; add a mouthless regression test.
- Integrator: README.md 3D Yoji counts.

## Acceptance criteria

- [ ] SHA-256 of all 8 target files matches the brief table.
- [ ] `pnpm --dir packages/mascots test` passes, including a test that the clips manifest has 0 `mouth_*` blendshapes and no `mat_yoji_mouth_inner` material.
- [ ] `cd packages/swift && swift test` passes, including the same mouthless assertion on the bundled manifest and the USDZ loading into RealityKit.
- [ ] `xcodebuild -scheme JoyDesign -destination 'generic/platform=iOS Simulator' build` succeeds.
- [ ] `bash scripts/precheck.sh` (Gate 1 via `psrw ship --no-deploy`) passes.
- [ ] Not promoted to main and no `0.4.3` tag (Patty runs Audy §4 Result Audit + promote + tag).
