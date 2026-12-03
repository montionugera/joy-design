# Off-goal findings (one line each)

- 2026-11-04 (F-093 critique): Studio Prism genre uses Tailwind indigo-700 + slate neutrals (PRODUCT.md anti-reference); retint toward brand navy/gold.
- 2026-11-04 (F-093 critique): Honey light canvas #fbf6ea is the cream band; cards barely separate.
- 2026-11-04 (F-093 critique): Add an "Audio & Studio" hub section for SoundController, SoundTile, AudioPlayer, CommandPalette, FilterChips, InspectorPane.
- 2026-11-04 (F-093 critique): AudioPlayer needs loading and error states; SoundTile hover-preview should require pointerType mouse.
- 2026-11-06 Brand Assets page download links 404 under /design/ (apps/storybook-hub/build.js:5453 — no dist/design/brand). Found during F-094 review.
- 2026-11-25 (F-099): with `modern` active the design site is a faint recolour of Joy Classic: no page uses `--joy-seam-*` or `--joy-gradient-first-light`, so the brass seam and the First Light sky of F-097 are never shown. A small showcase (masthead or a theme page) would make the theme visible; needs a design pass.
- 2026-12-01 (F-105 review): React twin a11y gaps vs Svelte: TimePicker trigger role=button (Svelte combobox); aria-controls missing on Cascader/TreeSelect/TimePicker, aria-invalid on InputNumber/DatePicker, aria-disabled on Cascader/TreeSelect items. Contracts mark them "(Svelte only)".
- 2026-12-01 (F-105 review): Flex/Space/BentoGrid gaps are hard-coded px (no --joy-space-* binding); contracts list tokens: []. Consider binding gap to space tokens.
- F-104 follow-up: React Popconfirm DOM test for focus return after confirm/cancel.
- F-104 follow-up: Swift JoyBadge .gold (#DAB362) vs .warn (#DFAE68) only ΔE 6.4 apart — distinguish tones at token level.
- F-104 follow-up: storybook-hub nav-feedback row squeezes text at 390px (apps/storybook-hub/build.js:10216), pre-existing.
- F-104 follow-up: gen-swift-tokens.mjs treats unknown flags (e.g. --CHECK) as write mode; reject unknown args.
- [2026-12-01] F-108 review deferral: YojiRig/ThinkingDots status region mounts with its text, so some AT pairs may skip the announcement; keep an empty role=status mounted and fill it (change ThinkingDots + YojiRig bubble together).
- [2026-12-01] F-108 review deferral: joy-mascots does not declare joy-tokens >=0.3.1 (YojiRig colors) as a peer; README documents it. Also no Swift test drives YojiRigView .task wiring (only the pure YojiMotion.plan).
- [2026-12-03] F-110 visual-check deferral (LOW): cozy honey / cozy coral plush bodies are pale, so the thin cream "happy" eyes read only just; consider the 0.32 ink shadow or a darker cozy face-zone stop (Umi call).
- [2026-12-03] F-110 visual-check deferral (LOW): flat honey/drop vector bodies (F-108) differ from their plush outlines (gumdrop / leaning drop); flat triangle eyes sit a little low vs the reference face box.
- [2026-12-03] F-110 visual-check 2 deferral (LOW): hub plush table compares flat (vivid ramp) with plush (soft palette) so coral/lime read as different colors; 390 sideways tables need a scroll-fade hint; honey-column gold sparkles fade on light.
- [2026-12-03] F-110 silent-failure review deferrals (Minor): bad hex / unknown set|palette fall back silently (matches rig `pick`); failedKey never retries a picture after a transient error; Swift missing PNG not cached + no debug assert; mountYojiRig update() restarts motion (a cheer rig re-hops); unlabeled /rig is decorative while Svelte/React need decorative=true (documented).
