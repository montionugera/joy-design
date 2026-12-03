---
title: "YojiRig plush SSR asset URLs via static imports, renderYojiRig id type check"
id: F-111
status: refined
from_idea: I-122
---

# YojiRig plush SSR asset URLs via static imports, renderYojiRig id type check

## Problem

Source: Fahsai Gate C falsifier on F-110 (Row 32, HIGH) plus one LOW nit.
1. `YojiRig.svelte` takes plush URLs from `PLUSH_URLS` (`new URL("../assets/x.webp", import.meta.url).href`). Under Vite dev SSR and `vite build --ssr` that puts server `file:///...` paths into the HTML, unlike `Mascot.svelte`, which uses static `.webp` imports (`src/assets.js`).
2. `renderYojiRig(props, id)` coerces a non-string `id` (`undefined`, `null`) to "undefined"/"null" and accepts it.

## Why now

Blocks the 3.29 promote and the joy-mascots 0.3.0 publish (Gate C).

## Sketch

- `scripts/build-plush-assets.mjs` also generates `src/plush-assets.js` (+ `.d.ts`): `PLUSH_ASSETS` from static imports, separate from `src/assets.js` (its 70-key lock stays; flat still downloads no picture).
- `YojiRig.svelte` reads `PLUSH_ASSETS`.
- Package `files`, `publish-contract.test.mjs`, `consumer-smoke.sh` allowlist + required files include `src/plush-assets.js`.
- `renderYojiRig` throws unless `typeof id === "string"` and it is a plain identifier.

## Acceptance criteria

- [ ] consumer-smoke SSR (Vite dev SSR and prod `vite build --ssr`) renders `YojiRig finish="plush"` with a rewritten asset URL and zero `file:` in the HTML.
- [ ] `yoji-rig.test.js` asserts `PLUSH_ASSETS` covers the same 42 keys as `PLUSH_URLS` and `YojiRig.svelte` imports it, not `PLUSH_URLS`.
- [ ] `renderYojiRig({}, undefined)` and `renderYojiRig({}, null)` throw (unit test).
- [ ] mascots tests, publish-contract, consumer-smoke and full Gate 1 green; ship `--no-deploy`; no promote or publish.
