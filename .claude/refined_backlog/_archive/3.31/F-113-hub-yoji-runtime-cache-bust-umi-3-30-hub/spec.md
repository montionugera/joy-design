---
title: "Hub Yoji runtime cache-bust + Umi 3.30 Hub polish"
id: F-113
status: refined
from_idea: I-124
---

# Hub Yoji runtime cache-bust + Umi 3.30 Hub polish

Source brief: `/Users/pasitnusso/OpenBot/Shared/platform/briefs/task-design-hub-331-polish-cachebust.md` (`team_tasks #95`, Patty owner, Umi visual sign-off). Execution: wave-team lanes `mascots-media` + `storybook-hub`, then integrator, code + visual falsifiers.

## Problem

- `nginx.conf` serves `/design/yoji/*.js` with `expires 1y`; the Hub imports `/design/yoji/rig.js` and rig.js imports `./yoji-rig.js`, `./yoji-motion.js`, `./plush-urls.js` with no version, so browsers keep last release's runtime (Audy `#design` seq 384).
- Umi's four non-blocking 3.30 notes (msg `6dfc1729`): the Playground `palette` select looks live on `finish="flat"` where it does nothing; the Plush table caption `(5 shapes)` clips inside the 390px scroll box and nothing hints that the box scrolls; the native select chevron is invisible on Quantum Dark (the data-URL SVG's `currentColor` resolves to black inside `background-image`) and the bubble thinking dots use `--joy-text-muted`; the 16-shape strip wraps raggedly (3-3-2-2-2-3-1) at 390px.

## Sketch (frozen contract)

- **D1 cache-bust (storybook-hub):** content hash, not the release version (`last_promoted_version` lags the in-flight release and hotfixes never bump it). `build.js` reads the 4 runtime files once, hashes each leaf (`sha256(bytes).hex.slice(0, 8)`), rewrites rig.js's relative `./x.js` specifiers (import and re-export) to `./x.js?v=<hash of x>`, then hashes the rewritten rig.js. The page imports `/design/yoji/rig.js?v=<that hash>`; `dist/design/yoji/` gets the rewritten bytes, so every `?v=` equals the hash of the bytes served at that path and a change to any leaf changes rig.js's URL too.
- **D2 palette (storybook-hub):** while `finish` is `flat` the `palette` select is `disabled` and `aria-describedby` a visible helper note ("Palette applies to the plush finish."); choosing `plush` enables it, choosing `flat` disables it again. The rig props keep the last palette.
- **D3 Plush captions + scroll edge (storybook-hub):** both Plush-box tables move their caption text into a `<p>` above (outside) their `.hub-scroll-x`, referenced by the table's `aria-labelledby`. At `max-width: 640px`, `.hub-scroll-x` shows a scroll-edge shadow on a side only while more content lies past it (background-attachment local/scroll technique, token colors only). If this changes any of the 10 primitive baselines, scope it to `#view-mascots .hub-scroll-x`.
- **D4 chevron + thinking dot:** Hub-scoped (storybook-hub): the Playground native selects drop the data-URL background chevron and draw it as a masked pseudo-element on `.hub-yoji-playground__field` filled with `--joy-text-secondary` (dimmed with the disabled select). mascots-media: `.joy-yoji__bubble.joy-thinking-dots` `color` `--joy-text-muted` -> `--joy-text-secondary`.
- **D5 strip grid (storybook-hub):** the 16-shape strip becomes CSS grid: 4 equal columns (4x4) at `max-width: 640px`, 8 equal columns (2x8) above.
- **D6 package (mascots-media + integrator):** `@montionugera/joy-mascots` 0.3.1 -> 0.3.2; `scripts/test/publish-contract.test.mjs` lock and README heading follow.

Out of scope (filed to `docs/superpowers/ideas.md`): the root `select.joy-select` chevron bug in `packages/tokens/build.js` (affects every consumer's dark native select); the 12x6 eyes matrix caption inside its scroll box.

## Acceptance criteria

- [ ] Hub HTML imports `/design/yoji/rig.js?v=<8 hex>`; served rig.js imports/re-exports `./yoji-rig.js?v=`, `./yoji-motion.js?v=`, `./plush-urls.js?v=` with 8-hex values; for all 4 URLs `sha256(fetched body).slice(0, 8)` equals its `?v=` (Playwright); the live rig still mounts with no failed request.
- [ ] Playground: `palette` is disabled with a visible helper note bound by `aria-describedby` on load (`finish=flat`); `plush` enables it and the rig re-renders with the chosen palette; `flat` disables it again.
- [ ] Plush 16-shape caption text (incl. `(5 shapes)`) is outside `.hub-scroll-x`, fully inside the viewport at 390x844 (right edge <= 390, `scrollWidth <= clientWidth`), and the table's accessible name is the caption.
- [ ] At 390px a horizontally scrollable `.hub-scroll-x` has a scroll-edge gradient background; at 1280px it does not.
- [ ] Quantum Dark (palette `quantum`, theme `dark`): Playground select chevron is painted with the computed `--joy-text-secondary`; `select.joy-select` there has no data-URL background-image.
- [ ] Bubble `.joy-thinking-dots__dot` computed background equals computed `--joy-text-secondary` (Hub test) and mascot.css has no `--joy-text-muted` on the bubble (mascots test).
- [ ] 390px: the 16 strip figures sit in exactly 4 distinct columns x 4 rows with equal widths; 1280px: 8 columns x 2 rows.
- [ ] `scripts/lint-colors.sh` 0; no hex/rgb/hsl literals added outside `packages/tokens/src/tokens.json`; zero OS emojis.
- [ ] `@montionugera/joy-mascots` is 0.3.2 and `publish-contract.test.mjs` locks 0.3.2; `consumer-smoke` green.
- [ ] `test:visual` 10 primitive baselines 0 diff; `test:a11y` 0 critical/serious; `mascots.spec.ts` + `yoji-live.spec.ts` green.
