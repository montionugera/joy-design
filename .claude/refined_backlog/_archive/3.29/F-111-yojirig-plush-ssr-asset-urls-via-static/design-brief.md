# Design Brief: F-111 YojiRig plush SSR asset URLs (`I-122`)

- **Source:** Fahsai Gate C falsifier on F-110 (Row 32, HIGH) + LOW nit on `renderYojiRig` id; restated in `spec.md`.
- **No visual change.** The plush picture, tint filter, face, sizes, fallback and a11y are F-110's (see the F-110 design brief). Only where the Svelte rig gets the picture URL changes: static `.webp` imports (`PLUSH_ASSETS`), the same mechanism `Mascot.svelte` uses, so server-rendered HTML carries a URL the browser can fetch instead of a server `file:///` path.
- **Flat stays picture-free:** no `<image>` is rendered in flat, so no plush file is fetched; the 70-picture Mascot map (`assets.js`) is unchanged.
- **React / `/rig`:** unchanged (`new URL`), documented in the README for server renders.
