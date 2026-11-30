---
title: "Wave 1A modernize: joy-tokens 0.3.0 (dark overlay, bevel, concentric radii, tracking, tabular-nums, Honey tactile lip, tokens.css split) + svelte/react overlay motion, tactile press, ThinkingDots"
id: F-103
status: refined
from_idea: I-114
---

# Wave 1A modernize: joy-tokens 0.3.0 + joy-svelte/joy-react 0.3.0 polish

Design source (locked by Umi, 2026-11-30): `/Users/pasitnusso/OpenBot/Shared/platform/joy-design-modernize-wave1-spec.md` §2 (Part A).

## Problem

- Dark `surface.overlay` = `{color.navy.800}`, identical to `surface.card`: modals/popovers do not separate from cards.
- Depth relies on heavy blurred shadows; no crisp 1px specular top-edge token.
- Single control radius (6px) reads boxy; no dense / tactile variants for concentric nesting.
- Only `-0.015em` / `0em` tracking; display headings look loose.
- Numeric columns jitter (ad-hoc `tabular-nums` rules, no utility, not default on Table/MetricTile/Statistic).
- Honey genre buttons: static `0 4px 0` lip on `--solid` only, no press collapse; forced `white-space: nowrap` breaks multi-line mobile buttons.
- `dist/theme.css` is a 289 KB monolith; consumers cannot load tokens only.
- Overlays (Modal/Drawer/Popconfirm/CommandPalette) pop without enter/exit motion; no tactile button press; no ThinkingDots primitive.

## Why now

Wave 1 unblocks all 4 product surfaces (joymify-portal, joy-quest, joy-companion, quant). Wave 2 needs `tokens.css`; Wave 3 needs Honey tactile + ThinkingDots.

## Sketch

Tokens (`packages/tokens/src/tokens.json`, `build.js`, genres source):
- dark `surface.overlay` -> `{color.navy.500}` (#14253e; design change by Umi 2026-11-30, supersedes navy.700). navy.500 vs card navy.800 is ~1.12:1, so the bevel border still carries the edge; muted text on it is 7.16:1, text.disabled 4.22:1 (WCAG-exempt).
- `--joy-border-bevel`: dark `rgba(255,255,255,0.14)`, light `rgba(255,255,255,0.7)`; used as `border-top-color` on card/overlay surfaces.
- radii: `control-sm: 6px`, `control: 8px`, `control-tactile: 12px` (keep `card: 12px`, `overlay: 16px`).
- tracking: `--joy-tracking-display: -0.028em`, `--joy-tracking-tight: -0.018em`.
- `.joy-tabular-nums` utility (`font-variant-numeric: tabular-nums`) + default on Table, MetricTile, Statistic, numeric badges.
- Honey (`genres.css`): `--solid` and `--outline` get `border: 2px solid var(--joy-button-lip)` + `box-shadow: 0 4px 0 var(--joy-button-lip)`; hover `translateY(-1px)` / `0 5px 0`; active `translateY(3px)` / `0 1px 0` (80ms); release 220ms spring; remove forced `white-space: nowrap` on multi-line mobile buttons; reduced-motion = no transform.
- Build emits `dist/tokens.css` (variables + light/dark, target ~15 KB) and `dist/components/*.css`; `dist/theme.css` stays a backward-compatible full bundle; package `exports` add `./tokens.css` and `./components/*`.

Components (`packages/svelte`, `packages/react`, parity):
- Modal/Drawer/Popconfirm/CommandPalette: 140ms `cubic-bezier(0.22,1,0.36,1)` fade + `scale(0.97->1)` (Drawer: slide) on enter and exit; `prefers-reduced-motion: reduce` -> no motion.
- Standard buttons/chips: `:active { transform: scale(0.98) }` (not Honey genre, which uses the lip); interactive Card: subtle hover border/elevation shift.
- New `<ThinkingDots size="sm|md" label="Thinking..." />`: 3 dots, stagger 0/140/280ms, `translateY(-3px)`, `role="status"` + `aria-live="polite"`, opacity-only under reduced motion; Storybook story.
- Bump tokens/svelte/react to 0.3.0 (no publish).

## Acceptance criteria

- [x] Dark `--joy-surface-overlay` resolves to navy.500 and `contrast.test.js` passes (text primary/secondary/muted on overlay >= 4.5:1).
- [x] `--joy-border-bevel`, `--joy-radius-control-sm|control|control-tactile` (6/8/12px), `--joy-tracking-display|tight` exist in light and dark output, covered by tests.
- [x] `.joy-tabular-nums` exported; Table, MetricTile, Statistic render with `tabular-nums` by default in svelte and react.
- [x] Honey solid + outline buttons have lip rest/hover/active states; no forced `white-space: nowrap`; reduced-motion disables transforms.
- [x] `dist/tokens.css` exists (< 20 KB) and `dist/components/*.css` exist; `dist/theme.css` still contains every selector it had before (backward-compat test).
- [x] Modal/Drawer/Popconfirm/CommandPalette animate in and out over 140ms out-quint in svelte and react; no motion under `prefers-reduced-motion: reduce`.
- [x] Standard buttons scale to 0.98 on `:active`; interactive Card shifts border on hover.
- [x] `<ThinkingDots />` exists in svelte and react with a story, `role="status"`, and unit tests.
- [x] `pnpm build`, `pnpm test`, and `apps/storybook-hub` `a11y.spec.ts` pass.
