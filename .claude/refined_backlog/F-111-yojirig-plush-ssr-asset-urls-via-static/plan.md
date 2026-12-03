# YojiRig plush SSR asset URLs via static imports, renderYojiRig id type check Implementation Plan

One surgical round for Fahsai's Gate C findings on F-110 (Row 32 HIGH + one LOW). Ship `--no-deploy`; STOP before promote / publish.

1. Red: consumer-smoke renders `YojiRig finish="plush"` through Vite dev SSR and `vite build --ssr` and rejects any `file:` href (red run: `file:///.../yoji-fluffy-octopus.webp`).
2. `build-plush-assets.mjs` also generates `src/plush-assets.js` (+ `.d.ts`): `PLUSH_ASSETS` from static imports; `src/assets.js` and its 70-key lock unchanged; picture bytes unchanged.
3. `YojiRig.svelte` reads `PLUSH_ASSETS`; React and `/rig` keep `PLUSH_URLS` (README documents React SSR).
4. Package `files`, publish contract, smoke allowlist + required files include `src/plush-assets.*`.
5. `renderYojiRig` requires `typeof id === "string"` (unit test: undefined, null, 7).
6. Unit test: `PLUSH_ASSETS` keys = `PLUSH_URLS` keys; Svelte imports plush-assets; Svelte plush href is the static-import URL.
7. Gate 1, review, `psrw ship --no-deploy`.
