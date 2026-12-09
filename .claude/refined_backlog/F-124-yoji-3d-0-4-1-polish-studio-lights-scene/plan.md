# Yoji 3D 0.4.1 polish: studio lights, scene-attached clips, prototype cache, crowned static fallback Implementation Plan

Source of truth: `/Users/pasitnusso/OpenBot/Shared/briefs/TASK-DESIGN-YOJI-3D-V041-POLISH.md` (Audy #L156, preflight PASS 30d58c21). Single lane `native-sdks` (`packages/swift/**`) plus the README 3D section.

1. M2: copy the 4 crowned 384px PNGs to `Resources/Models/yoji-fluffy-static-*.png`; `Yoji3DResources.staticImageURL(for:)`; `Yoji3DStaticView` (ImageIO, cached, `YojiRigView(palette: .cozy)` only when missing) for both static fallback and placeholder.
2. H1: `Yoji3DRealityStage { root, model }` with key 3200 / fill 1800 / rim 2000 white `DirectionalLight`s.
3. H2: `Yoji3DRealityStage.play` slices `availableAnimations.first` only and throws while `root.scene == nil`; clip tasks gate on `stage != nil && isAttached`.
4. M1: `Yoji3DModelCache.shared` shares the in-flight load per URL; placeholder drops one `SceneEvents.Update` tick after attach with a 0.15s ease-out.
5. Tests in `Yoji3DViewTests.swift`; verify root + `packages/swift` `swift test`, iOS Simulator `xcodebuild`, `scripts/lint-colors.sh`, Gate 1. Review: code review + silent-failure review, one fix round. Then `psrw ship --no-deploy`. No promote, no `0.4.1` tag.
