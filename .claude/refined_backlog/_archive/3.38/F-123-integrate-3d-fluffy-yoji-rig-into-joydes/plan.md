# Integrate 3D Fluffy Yoji rig into JoyDesign Swift and joy-mascots Implementation Plan

Source of truth: `/Users/pasitnusso/OpenBot/Shared/briefs/TASK-DESIGN-YOJI-3D-RIG-INTEGRATION.md` (team_tasks #319). Lanes follow `.claude/team-org.json`.

1. Pass 1 `native-sdks` (`packages/swift/**`): `Resources/Models/{YojiFluffy.usdz, yoji-fluffy-clips.json}` via `.copy`; `Yoji3DView.swift` (manifest, resources, fallback policy, RealityKit/SceneKit view with single-timeline clip slicing); `YojiRigView` tap guard; `Yoji3DViewTests.swift`. Verify `cd packages/swift && swift test`.
2. Pass 2 `mascots-media` (`packages/mascots/**`): `assets-3d/{YojiFluffy.glb, yoji-fluffy-clips.json}`, `src/yoji-3d.{js,d.ts}`, `./3d` export, PROVENANCE, tests, version `0.4.0` (bump committed last, after shipped sources, per the publish-contract drift guard). Verify `pnpm --dir packages/mascots build && test && check`.
3. Pass 3 `integrator`: root `Package.swift` `.copy("Resources/Models")`, `scripts/test/publish-contract.test.mjs` mascots row, README 3D section. Verify root `swift test`, `packages/swift` `swift test`, `bash scripts/precheck.sh`.
4. Review: code review + silent-failure review, one fix round. Then `psrw ship --no-deploy`. No promote, tag or publish.
