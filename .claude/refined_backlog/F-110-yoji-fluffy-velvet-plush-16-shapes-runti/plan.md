# Yoji fluffy/velvet plush 16 shapes + runtime LUT, joy-mascots/rig export, warm acoustic SFX 51 to 56 Implementation Plan

Executed in one session (TASK-PATTY-JOYDESIGN-YOJI-PLUSH-030). Ship with `psrw ship --no-deploy`; STOP before promote / publish.

1. Trace the 11 new shapes from the fluffy masters (`packages/mascots/scripts/trace-bodies.mjs`, IoU >= 0.983) into `BODIES`; face boxes from `fluffy-16-metrics.json`.
2. `yoji-rig.js`: 16 shapes, honor `finish`, `set`, `palette`, hex `color`, `decorative`; `TINT_STOPS` + `tintTable()` (playground formula); `setYojiDefaults()`.
3. Assets: `scripts/build-plush-assets.mjs` -> 42 WebPs + `src/plush-urls.js` + 21 Swift PNGs (8-bit; measured vs RGBA, no visible edge artifacts).
4. Renderers: Svelte, React and `src/rig.js` (`renderYojiRig`, `mountYojiRig`) emit identical markup; image error -> flat.
5. Swift: generator bakes 16 bodies + 15 tint tables; `YojiRigView` `.plush` via `Bundle.module` + CPU LUT; `.flat` fallback.
6. joy-brand sfx 51 -> 56 (`Original`), version 0.4.0; joy-mascots 0.3.0; publish contract + consumer smoke (incl. plain Vite + TS `/rig` app).
7. Hub plush showcase + specs; proof pack in `/Users/pasitnusso/OpenBot/Shared/reviews/joy-design-yoji-plush-030/`.
8. Gate 1, reviews, `psrw ship --no-deploy`.
