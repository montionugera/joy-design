---
title: "Yoji 3D 0.4.2: RealityRenderer to MTKView host for multi-instance animation"
id: F-125
status: refined
from_idea: I-136
---

# Yoji 3D 0.4.2: RealityRenderer to MTKView host for multi-instance animation

Canonical brief: `/Users/pasitnusso/OpenBot/Shared/briefs/TASK-DESIGN-YOJI-3D-V042-MULTI-INSTANCE.md` (Audy #L157, Audy preflight PASS 7c9309bd, reply 65f372f3).
Evidence: `/Users/pasitnusso/OpenBot/Shared/artifacts/jq-132-yoji-3d-qa-v2/reality-renderer-2x-srgb-proof.png` (Umi Gate C v2 NO-GO on joy-quest F-103).

## Problem

In JoyDesign 0.4.1 every `Yoji3DView` hosts its stage in SwiftUI `RealityView`. On iOS, with two or more views mounted at once, only the first animates; the second renders 0 px (frozen). Clone vs. fresh load and `ARView(.nonAR)` all reproduce it. `RealityRenderer -> MTKView (.bgra8Unorm_srgb)` renders both live.

## Why now

joy-quest release/1.32 (F-103) is blocked on Gate C v2 NO-GO until JoyDesign 0.4.2 lands.

## Sketch

Lane `native-sdks`, `packages/swift/**` only.
- `Yoji3DRealityStage { root, model, camera }` with a 4-point white rig: key 4200 @ [2,2.6,3], fill 2600 @ [-2.4,1.2,2.2], rim 2000 @ [0,2.4,-2.4] -> [0,0.15,0], bounce 1600 @ [0,-2,2.4] -> [0,0.1,0].
- `Yoji3DRealityView` hosts an `MTKView` (`.bgra8Unorm_srgb`, clear, 30 fps, `framebufferOnly = false`) driven by `RealityRenderer` via a hoisted `PlatformViewRepresentable`, guarded by `#if canImport(RealityKit) && canImport(MetalKit)`.
- Audy traps: (1) `scenePhase != .active` pauses the MTKView; dismantle pauses, nils delegate, tears down. (2) Metal device + `RealityRenderer` + stage created and attached inside `.task`; failures go to `clips.onFailure`. (3) `inFlight` backpressure, `@Sendable` whenScheduled/onComplete, one `@MainActor` hop after `hasPlayed`. (4) transparent background without color literals (iOS `isOpaque = false`, macOS `wantsLayer` + layer non-opaque). (5) test textures never `.managed`.
- Placeholder stays until the first presented Metal frame after `hasPlayed`, then 0.15 s crossfade; 5 s watchdog log kept.

## Acceptance criteria

- [ ] `Yoji3DRealityStage` exposes `camera: PerspectiveCamera` and its root holds exactly 4 white `DirectionalLight`s with intensities [4200, 2600, 2000, 1600].
- [ ] New `testTwoClonedStagesAnimateIndependentlyInSeparateRealityRenderers`: two clones from one `Yoji3DModelCache` prototype in two `RealityRenderer`s, `thinking_loop` on one and `cheer_oneshot` on the other, 10 ticks into 64x64 `.bgra8Unorm_srgb` textures; both controllers `time > 0` and both models `jointDiff > 0` (skips cleanly without a Metal device).
- [ ] Root `swift test` and `packages/swift` `swift test` both pass 100%.
- [ ] `xcodebuild -scheme JoyDesign -destination 'generic/platform=iOS Simulator' build` succeeds.
- [ ] `bash scripts/lint-colors.sh` 0 violations; `node scripts/gen-design-md.mjs --check` passes; Gate 1 precheck passes.
- [ ] No `NSColor(`/`UIColor(`/hex/rgb/hsl literals in `packages/swift/Sources/**`.
- [ ] Not promoted to main and no `0.4.2` tag (Patty runs Audy §4 Result Audit + promote + tag).
