---
title: "Hub mobile subnav full-bleed, compact buy pill, Thai hero CTA wrap"
id: F-122
status: refined
from_idea: I-133
---

# Hub mobile subnav full-bleed, compact buy pill, Thai hero CTA wrap

Brief: /Users/pasitnusso/OpenBot/Shared/plans/2026-12-09-joy-design-subnav-mobile-polish-brief.md (lane storybook-hub, apps/storybook-hub/** only).

## Problem

On phone the Apple landing `.apple-subnav` is inset by `.content-area` padding, the `.apple-subnav__buy` pill is inflated to 44px by the coarse-pointer `--joy-control-height-sm`, and the Thai hero CTA `สั่งซื้อล่วงหน้า` wraps mid-word while the H1 orphans `ใหม่` at 375px.

## Why now

Umi Gate C Visual QA for release 3.37; Audy preflight PASS f88168a6 with five guardrails.

## Sketch

1. Parameterize `.content-area` phone padding via `--hub-content-pad-top` / `--hub-content-pad-x` (portal-mode overrides), pull `.apple-subnav` flush with negative margins inside `@media (max-width: 767px)`.
2. Drop the 60px `--apple-subnav-height` override; 36px `.apple-subnav__buy.joy-button--sm` with a `::after` hit box of at least 44px.
3. At `<=480px` stack `.apple-intro__cta-group` with nowrap buttons; `text-wrap: balance` on `.apple-headline`.

## Acceptance criteria

- [ ] At 390x844, 375x667, 360x640 `.apple-subnav` is full-bleed (left <= 1, right matches `.topbar` within 1px), docks flush to `.topbar` bottom at scrollTop 0 and 900, with zero horizontal overflow on document and `.main`.
- [ ] `.apple-subnav__buy` is 34..38px tall on phone inside a 56px subnav, its `::after` hit box is at least 44px tall, and `inner.scrollWidth - inner.clientWidth <= 0`.
- [ ] Both hero CTAs render on a single line at 390, 375 and 360 widths with no overflow; `scrollToAppleScene('apple-scene-posture')` lands 0..24px below the subnav.
- [ ] 1280x800 desktop and 820x1180 tablet are regression-free; portal-mode has no overflow.
- [ ] Only `apps/storybook-hub/**` changes; `validate_org.py check-diff --lane storybook-hub --base origin/main` exits 0 and Gate 1 passes.

## Acceptance evidence

Playwright `apple-narrative-and-heroes.spec.ts` on desktop-chrome and mobile-chrome plus six screenshots in /Users/pasitnusso/OpenBot/Shared/screenshots/joy-design-subnav-polish/.
