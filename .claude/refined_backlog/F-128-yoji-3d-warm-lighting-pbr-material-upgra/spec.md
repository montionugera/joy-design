---
title: "Yoji 3D warm lighting + PBR material upgrade (0.4.5)"
id: F-128
status: refined
from_idea: I-139
---

# Yoji 3D warm lighting + PBR material upgrade (0.4.5)

Source brief: `/Users/pasitnusso/OpenBot/Shared/briefs/joy-design-045-yoji-3d-lighting.md`
(TASK-PATTY-JOYDESIGN-045-YOJI-3D-LIGHTING; spec authority Umi, ios-home-buttons-yoji-overhaul-spec §4.1).
Canonical reference: `joy-quest/ios/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png`.

## Problem

The native Swift `Yoji3DView` renders Yoji as chalky, desaturated cream instead of warm golden honey:

1. `Yoji3DRealityStage.studioLights` blasts ~10,400 lux of four pure-white 6500K directional lights,
   pushing yellow into ACES Filmic's shoulder and flattening spherical shading.
2. `YojiFluffy.usdz` ships `mat_yoji_eye_gloss` matte (roughness 0.45, clearcoat 0) and
   `mat_yoji_plush_body` without velvet sheen.
3. The SceneKit fallback (`Yoji3DSceneStage`) uses cool 5200–6500K temperatures.

## Why now

The joy-quest iOS home-button overhaul (Umi §4.1) needs the Swift Yoji to match the AppIcon reference
before Swift package `0.4.5` is tagged.

## Sketch

Scope: `packages/swift/Sources/JoyDesign/Yoji3DView.swift` and
`packages/swift/Tests/JoyDesignTests/Yoji3DViewTests.swift` only.

- Warm 3-point + bounce rig (~3,800 lux): key 1850 / fill 620 / rim 950 / bounce 380 with warm RGB
  colours on a new `StudioLight.color` field (RealityKit colour typealiases, no `UIColor(`/`NSColor(`).
- Runtime material upgrade on the cloned model (never the cached prototype), by material name:
  body honey tint `(1.0, 0.91, 0.74)` preserving texture, roughness 0.88, metallic 0, sheen tint
  `(1.0, 0.90, 0.62)`; eye gloss roughness 0.08, clearcoat 1.0, clearcoatRoughness 0.04, specular 0.85.
- SceneKit fallback rig to warm Kelvin: 4800/720, 3800/240, 5000/480, ambient 4200/160.
- Audit `.bgra8Unorm_srgb` against real `RealityRenderer` pixels.
- Mouthless invariant: zero mesh/rig/blendshape changes.

## Acceptance criteria

- [ ] `studioLights` intensities are `[1850, 620, 950, 380]` with the brief's positions, targets and warm RGB colours, and each light's colour is applied at init.
- [ ] After `Yoji3DRealityStage` init, `mat_yoji_plush_body` carries honey tint + sheen + roughness 0.88 + metallic 0 with any base texture preserved.
- [ ] After init, `mat_yoji_eye_gloss` has roughness 0.08, clearcoat 1.0, clearcoatRoughness 0.04, specular 0.85.
- [ ] The shared cached prototype's materials are unchanged after a stage is built (test proves it).
- [ ] SceneKit fallback lights use the brief's four warm (type, Kelvin, intensity, position) tuples.
- [ ] A RealityRenderer 512x512 render test asserts fur saturation bands p10 >= 0.72, p50 0.78–0.88, p90 >= 0.40 with warm hue; with `YOJI_RENDER_DUMP_DIR` set it writes `yoji-045-idle.png` and `yoji-045-cheer.png`.
- [ ] `testBundledRigIsMouthless` stays green and untouched.
- [ ] `swift test`, `bash scripts/lint-colors.sh` and `bash scripts/precheck.sh` pass.
