# Yoji 3D 0.4.2: RealityRenderer to MTKView host Implementation Plan

Source of truth: `/Users/pasitnusso/OpenBot/Shared/briefs/TASK-DESIGN-YOJI-3D-V042-MULTI-INSTANCE.md` (Audy #L157, preflight PASS 7c9309bd). Single lane `native-sdks` (`packages/swift/**`).

1. `Yoji3DRealityStage`: add `camera: PerspectiveCamera`, 4-point white rig 4200/2600/2000/1600.
2. Hoist `PlatformViewRepresentable` to file scope; `Yoji3DRealityView` hosts an `MTKView` + `RealityRenderer` (`Yoji3DRealityHost`) behind `#if canImport(RealityKit) && canImport(MetalKit)`.
3. Traps 1-4: scenePhase pause + dismantle teardown; device/renderer/stage built in `.task`, errors to `clips.onFailure`; `inFlight` backpressure with clamped dt, one MainActor hop after `hasPlayed`; transparent background without color literals.
4. P2: placeholder until first presented frame after `hasPlayed`, 0.15 s crossfade, 5 s watchdog kept.
5. Tests in `Yoji3DViewTests.swift` (4-light + camera; 2-instance RealityRenderer deformation, Trap 5 private texture). Verify root + `packages/swift` `swift test`, iOS Simulator `xcodebuild`, `lint-colors.sh`, `gen-design-md.mjs --check`, Gate 1. Code review + silent-failure review, one fix round. `psrw ship --no-deploy`. No promote, no `0.4.2` tag.
