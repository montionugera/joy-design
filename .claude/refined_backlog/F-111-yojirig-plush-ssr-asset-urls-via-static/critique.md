# Design Critique: F-111 YojiRig plush SSR asset URLs (`I-122`)

- **Red before the fix:** consumer-smoke Vite dev SSR rendered `YojiRig finish="plush"` with `href="file:///…/joy-mascots/assets/yoji-fluffy-octopus.webp"` (Fahsai Row 32 reproduced).
- **Green after:** consumer-smoke PASS. Vite dev SSR href `/node_modules/…/@montionugera/joy-mascots/assets/yoji-fluffy-octopus.webp` (file exists on disk); `vite build --ssr` href `/assets/yoji-fluffy-octopus-B6Gx21Dr.webp`; zero `file:` in either HTML. The plain Vite + TS `/rig` app still renders 16 shapes.
- **Automated gates:** Gate 1 `scripts/precheck.sh` passed (Playwright 865 passed, 333 per-project skips pre-existing, 0 failed; swift 279 + 25 + 25 + 19 + 6, 0 failures; Flutter ok); mascots 63 + 32; svelte-check 0 errors; publish-contract 28; impeccable `detect.mjs` on YojiRig.svelte: 0 findings. Plush WebPs and Swift PNGs regenerate byte-identical.
- **Independent review (opus aios-silent-failures, fresh context):** 0 Important. Fixed in this round: every `PLUSH_ASSETS` key is asserted to import its own file; the dev SSR smoke now checks the href points at a real file; README tells server callers of `renderYojiRig` to pass `urlOf`.
- **No visual change:** same picture, tint, face and fallback as F-110; the F-110 proof pack in `OpenBot/Shared/reviews/joy-design-yoji-plush-030/` still applies.
- **Known limit (documented, unchanged):** React and `/rig` keep `new URL(...)`; a React server render or a server call to `renderYojiRig` without `urlOf` still yields `file:` URLs.
