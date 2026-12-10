---
title: "Yoji 3D 0.4.4: bundle cute overhaul Fluffy Yoji rig"
id: F-127
from_idea: I-138
status: refined
---

# I-138 — Yoji 3D 0.4.4: bundle cute overhaul Fluffy Yoji rig

## Goal
Bundle the Umi Gate C approved 3D Fluffy Yoji Cute Overhaul rig (`asset-studio release/1.23 @ a3bcb6fe`, `F-127`, `9.1/10` GO, `11,320` tris, 7 joints, 6 mouthless blendshapes, 4 clips) into `joy-design` (`release/3.42`, SwiftPM tag `0.4.4`, `@montionugera/joy-mascots@0.4.2`).

## Acceptance Criteria
- [ ] Replace `YojiFluffy.usdz`, `YojiFluffy.glb`, both `yoji-fluffy-clips.json`, and 4 static fallback PNGs (`idle`, `thinking`, `cheer`, `try-again`) byte-for-byte with verified SHA-256 parity against `/Users/pasitnusso/OpenBot/Shared/learning-companion/fluffy-yoji-3d/`.
- [ ] Bump `@montionugera/joy-mascots` to `0.4.2` in `packages/mascots/package.json`, `packages/mascots/test/package.test.js`, and `scripts/test/publish-contract.test.mjs`.
- [ ] Update `README.md` and `packages/mascots/PROVENANCE.md` with `11,320` tris, `asset-studio release/1.23 @ a3bcb6fe (F-127)`, and Umi Gate C `9.1/10` GO scores.
- [ ] Add binary GLB JSON-chunk mouthless check in `packages/mascots/test/yoji-3d.test.js`.
- [ ] All local gates pass (`pnpm --dir packages/mascots test`, `node --test scripts/test/publish-contract.test.mjs`, `scripts/lint-colors.sh`, `scripts/gen-design-md.mjs --check`, `swift test`, iOS Simulator `xcodebuild`, `scripts/precheck.sh`).
