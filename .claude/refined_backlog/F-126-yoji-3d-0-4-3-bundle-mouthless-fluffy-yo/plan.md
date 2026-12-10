# Yoji 3D 0.4.3: bundle mouthless Fluffy Yoji rig Implementation Plan

Brief: `/Users/pasitnusso/OpenBot/Shared/briefs/TASK-DESIGN-YOJI-3D-V043-MOUTHLESS.md`. Wave-team, two disjoint lanes, no runtime code changes.

1. `mascots-media` (`packages/mascots/**`): byte-copy `YojiFluffy.glb` + `yoji-fluffy-clips.json`, add the mouthless test to `test/yoji-3d.test.js`, update PROVENANCE.md section 5. Verify: `pnpm --dir packages/mascots test`.
2. `native-sdks` (`packages/swift/**`): byte-copy `YojiFluffy.usdz`, `yoji-fluffy-clips.json` and 4 static PNGs, add `testBundledRigIsMouthless`. Verify: `swift test`, `xcodebuild -scheme JoyDesign -destination 'generic/platform=iOS Simulator' build`.
3. Integrator: README 3D Yoji counts; joy-mascots 0.4.0 -> 0.4.1 in `packages/mascots/package.json` and `scripts/test/publish-contract.test.mjs` (the drift guard requires a bump for `assets-3d` changes). SHA-256 check of all 8 targets.
4. Gate 1 via `psrw ship --no-deploy`. No promote, no tag.
