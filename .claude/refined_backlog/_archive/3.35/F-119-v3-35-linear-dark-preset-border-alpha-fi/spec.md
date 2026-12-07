---
title: "v3.35 Linear dark preset, border-alpha, FinUI tokens, picker a11y, brand 404"
id: F-119
status: refined
from_idea: I-130
---

# v3.35 Linear dark preset, border-alpha, FinUI tokens, picker a11y, brand 404

Source brief: `TASK-DESIGN-JOYDESIGN-335-FINUI-A11Y` (`~/OpenBot/Shared/briefs/joy-design-v335-finui-a11y.md`), design-report P0 #2 + P1 #4 Slice 1. Hex values below are locked with Umi (visual/UX sign-off).

## Problem

- No warm-neutral "Linear-style" dark ladder and no translucent hairline border tokens; `:root` / `[data-theme]` never declare `color-scheme`, so native controls and scrollbars stay light in dark mode.
- Trading UIs reuse `--joy-status-*` for price polarity (up/down/long/short); no colour-blind-safe polarity mode.
- Pickers nest interactive elements in `role="combobox"`: Cascader/TreeSelect Clear and TreeSelect tag-remove buttons (keyboard Clear dead: combobox keydown preventDefaults Enter/Space; axe `nested-interactive`), TimePicker readonly `<input tabindex=-1>`; TimePicker combobox has no accessible name/`id` forwarding (F-115/F-116 follow-ups in `docs/superpowers/ideas.md`).
- `TreeSelect.svelte` throws `effect_update_depth_exceeded` on plain mount under happy-dom (no Svelte DOM tests).
- F-094: `/design/#brand` download links 404 because `apps/storybook-hub/build.js` copies brand assets only to `dist/brand/`, not `dist/design/brand/`.

## Why now

ROI Wave 2 Rank #2 (Team Tasks #213). Picker a11y defects are WCAG 2.2 failures already logged twice.

## Sketch

Waves (one worktree, MECE lanes from `.claude/team-org.json`):
1a tokens-brand: `color-scheme` in root/light/dark/media blocks; `semantic.{light,dark}.border-alpha.{subtle,default,strong}` and `semantic.{light,dark}.fin.{up,down,long,short,flat}{,-bg}` in tokens.json; `[data-fin-mode="colorblind"]` overrides emitted by build.js (light, dark, media-dark) from tokens.json values; additive `preset.linear` (light+dark, hex only, all `preset.modern` keys); gen-dart preset list; contrast tests; frozen picker wrapper CSS; tokens 0.3.4.
1b native-sdks: regenerate/verify Swift, Kotlin, Dart token outputs (`swift test`).
2 web-components: Svelte+React Cascader/TreeSelect Clear & tag-remove as siblings of the combobox; TimePicker span value + id/aria-label/aria-labelledby; TreeSelect.svelte mount fix; happy-dom tests; svelte/react 0.3.4.
3 storybook-hub: brand assets to `dist/design/brand/` + Playwright 200 check; picker demos updated; axe `nested-interactive`/`aria-input-field-name`; token showcase (fin, border-alpha, linear); Gate C screenshots in `.claude/evidence/3.35/`.
4 integrator: publish-contract pins 0.3.4, parity STRUCTURAL_CLASSES if needed, gen-design-md, ideas.md resolved, Gate 1.

Values (light / dark):
- border-alpha subtle/default/strong: rgba(20,37,62,.08/.14/.24) / rgba(255,255,255,.08/.14/.24)
- fin up `#0d7140`/`#e4f5ec` | `#34d399`/`#102e26`; down `#b91c1c`/`#fdecec` | `#f87171`/`#35181d`; long `#0d6b73`/`#e4f4f6` | `#2dd4bf`/`#0e2d2d`; short `#a61d4d`/`#fbeaf0` | `#fb7185`/`#361722`; flat `#52504a`/`#ece9e2` | `#a3a8b5`/`#252932`
- colorblind light: up `#005fa3`/`#e5f1fb`, down `#b84200`/`#fdf0e6`, long `#0b6682`/`#e5f3f7`, short `#9d3800`/`#fbece2`; dark: up `#56b4e9`/`#112a3b`, down `#f59342`/`#362211`, long `#7cc4f5`/`#132d40`, short `#fb923c`/`#382010`; flat inherited
- linear dark: sunken `#101114`, canvas `#15161a`, card `#1c1e24`, raised/overlay `#24272f`, text primary `#f4f2ec`, secondary `#b4b2ac`, muted `#94938e`, accent `#dab362`

Out of scope: promote to main, `packages-v*` tag, publishing, new dependencies, lockfile changes, `oklch()` literals, editing `ramps.mjs` (user guardrail: hex only in tokens.json; drift logged to ideas.md).

## Acceptance criteria

- [ ] dist/tokens.css and theme.css declare `color-scheme: light` in `:root` and `[data-theme="light"]`, `color-scheme: dark` in `[data-theme="dark"]` and the prefers-color-scheme dark block; existing classic dark tokens unchanged (contrast.test.js, theme-0.2.2-selectors fixture pass)
- [ ] `--joy-border-alpha-{subtle,default,strong}` emitted for light and dark with the locked values; no raw rgba in build.js componentStyles
- [ ] `--joy-fin-{up,down,long,short,flat}` and `-bg` emitted for light/dark; `[data-fin-mode="colorblind"]` overrides emitted for light, `[data-theme="dark"]` and media-dark; tests assert >= 4.5:1 for every fin fg on its own -bg, surface card/canvas/sunken (light+dark), colorblind variants, and preset.linear dark surfaces
- [ ] `[data-palette="linear"]` light and dark blocks exist with every `preset.modern` key; ladder sunken < canvas < card <= raised by luminance; no `#000`; text-muted >= 4.5:1 on raised; accent >= 4.5:1 on canvas
- [ ] Dart/Swift/Kotlin generated tokens include linear (Dart preset list) and regenerate cleanly; `swift test` passes
- [ ] Cascader, TreeSelect (single + multiple), TimePicker in Svelte and React have zero interactive descendants inside `role="combobox"` (happy-dom tests); combobox keeps aria-expanded + aria-controls
- [ ] Enter/Space on Clear (and TreeSelect tag-remove) clears without opening the popup and returns focus to the combobox (tests, both twins)
- [ ] TimePicker forwards `id`, `aria-label`, `aria-labelledby` to the combobox in both twins (tests)
- [ ] `TreeSelect.svelte` mounts under happy-dom without `effect_update_depth_exceeded` (test)
- [ ] Hub build writes brand assets to `dist/design/brand/`; brand.spec.ts asserts every `#view-brand a[download]` on `/design/#brand` returns 200 with non-HTML image/SVG body
- [ ] Hub a11y.spec runs axe `nested-interactive` + `aria-input-field-name` on picker demos with zero violations; hub showcases fin (with colorblind toggle), border-alpha and linear palette
- [ ] tokens/svelte/react package.json 0.3.4 and publish-contract PUBLISHED pins 0.3.4; parity check, lint-colors, gen-design-md --check, pnpm check, pnpm -r test and Gate 1 exit 0; pnpm-lock.yaml untouched
- [ ] Light + dark screenshots at 390x844 and 1280x800 saved under `.claude/evidence/3.35/`
- [ ] Landed on release/3.35 via `psrw ship --no-deploy`; not promoted
