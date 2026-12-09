---
title: "Yoji 3D 0.4.1 polish: studio lights, scene-attached clips, prototype cache, crowned static fallback"
id: F-124
status: refined
from_idea: I-135
---

# Yoji 3D 0.4.1 polish: studio lights, scene-attached clips, prototype cache, crowned static fallback

Canonical brief: `/Users/pasitnusso/OpenBot/Shared/briefs/TASK-DESIGN-YOJI-3D-V041-POLISH.md` (Audy #L156, Audy preflight PASS 30d58c21).
Evidence: `/Users/pasitnusso/OpenBot/Shared/artifacts/jq-132-yoji-3d-qa/QA-NOTES.md` (Umi Gate C NO-GO on joy-quest F-102).

## Problem

`Yoji3DView` in JoyDesign 0.4.0 has 4 blockers: (H1) the RealityKit stage has no lights, so the honey-gold plush renders muddy burnt-ochre; (H2) clips call `playAnimation` before `RealityView` attaches the stage to its scene, so playback never starts; (M1) every view reloads the USDZ and drops the placeholder before the first rendered frame (blank gap); (M2) the static fallback / placeholder is the crownless 2D `YojiRigView`, so the user sees two different mascots.

## Why now

joy-quest release/1.32 (F-102) is blocked on Gate C NO-GO until JoyDesign 0.4.1 lands.

## Sketch

Lane `native-sdks`, `packages/swift/**` only.
- H1: explicit `Yoji3DRealityStage { root, model }`; 3 white `DirectionalLight`s (key 3200 @ [2,2.6,3], fill 1800 @ [-2.4,1.2,2.2], rim 2000 @ [0,2.4,-2.4] looking at [0,0.15,0]).
- H2: slice `model.availableAnimations.first` only; gate clip tasks on `stage != nil && isAttached`, with `isAttached` set after `content.add(stage.root)` and `stage.root.scene != nil`.
- M1: `@MainActor Yoji3DModelCache` sharing the in-flight `Task<Entity, Error>` per URL, clone per view; drop the placeholder one `SceneEvents.Update` tick after attach, 0.15 s ease-out crossfade.
- M2: 4 crowned 384 px PNGs in `Resources/Models/yoji-fluffy-static-*.png`; `Yoji3DResources.staticImageURL(for:)`; shared `Yoji3DStaticView` for both static fallback and placeholder, `YojiRigView(palette: .cozy)` only when a PNG is missing.

## Acceptance criteria

- [ ] Root `swift test` and `packages/swift` `swift test` both pass, including new `Yoji3DViewTests` for the 4 fixes.
- [ ] All 4 static mood PNGs resolve from `Bundle.module`; `staticImageURL(for:)` maps idle/sleepy/focused -> idle, thinking, cheer, try-again.
- [ ] RealityKit stage root holds exactly 3 white `DirectionalLight`s (3200/1800/2000) with `castsShadow == false`; `stage.model` is the loaded model, never a light or camera.
- [ ] `Yoji3DModelCache` loads a URL once for concurrent callers and returns distinct clones.
- [ ] Clip playback slices only `availableAnimations.first` and runs only once the stage root is scene-attached.
- [ ] `xcodebuild -scheme JoyDesign -destination 'generic/platform=iOS Simulator' build` succeeds.
- [ ] `bash scripts/lint-colors.sh` reports 0 violations; Gate 1 `bash scripts/precheck.sh` passes.
- [ ] Not promoted to main and no `0.4.1` tag (Patty runs Audy §4 Result Audit + promote + tag).
