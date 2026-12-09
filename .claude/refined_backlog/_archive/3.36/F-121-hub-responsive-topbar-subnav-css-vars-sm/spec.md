---
title: "Hub responsive topbar/subnav: CSS vars, small-screen media queries, scroll-margin-top"
id: F-121
status: refined
from_idea: I-132
---

# Hub responsive topbar/subnav: CSS vars, small-screen media queries, scroll-margin-top

## Problem

In `apps/storybook-hub/build.js` the sticky chrome on the iPhone Duo landing (`#apple-landing`) is wired with magic numbers:

- `.topbar` is `min-height: 60px` (plus breakpoint-specific padding), but `.apple-subnav` is `position: sticky; top: 56px`. The subnav therefore tucks under (or gaps below) the topbar depending on the breakpoint.
- `.apple-subnav__inner` has no small-screen rules: title + badge + link + buy button sit in one nowrap flex row that can overflow or clip at 360-390px.
- `.mobile-menu-btn` (44px tap target) shares the cramped phone topbar with brand + theme/palette toggles; spacing is set ad hoc per breakpoint.
- `scrollToAppleScene()` uses `scrollIntoView()` with no `scroll-margin-top`, so a scene heading lands under topbar + subnav.

## Why now

Patty's iPhone Duo review flagged the floating menu button and the subnav overlap on phone; a long-term fix (variables, not more magic numbers) avoids per-breakpoint patching.

## Sketch

- `:root { --hub-topbar-height; --apple-subnav-height }`, redefined at `<=900px`, `<=767px`, `<=480px`, `<=360px` and for `body.portal-mode` where needed.
- `.topbar { height/min-height: var(--hub-topbar-height); box-sizing: border-box }`.
- `.apple-subnav { top: var(--hub-topbar-height) }`; small-screen rules for `__inner`, `__title-group`, `__badge`, `__actions` (shrink, ellipsis, hide badge at the narrowest tier).
- `.mobile-menu-btn` fixed 44x44, `flex: none`, consistent gap from brand.
- `.apple-scene { scroll-margin-top: calc(var(--hub-topbar-height) + var(--apple-subnav-height) + 16px) }`.

## Acceptance criteria

- [ ] `--hub-topbar-height` is defined on `:root` and the rendered `.topbar` height equals it at 1280x800, 390x844, 375x667 and 360x640.
- [ ] `.apple-subnav` stuck top equals `.topbar` bottom (|delta| <= 1px, no overlap, no gap) at all four viewports, after scrolling.
- [ ] `.mobile-menu-btn` is visible at <=900px, at least 44x44, and its rect intersects no other topbar control and no `.apple-subnav`.
- [ ] `.apple-subnav` has no horizontal overflow (`scrollWidth <= clientWidth`) and its children stay inside the viewport at 390, 375 and 360 widths.
- [ ] `.apple-scene` computed `scroll-margin-top` >= topbar + subnav height, and `scrollToAppleScene('apple-scene-posture')` lands the scene top at or below the subnav bottom.
- [ ] Desktop 1280x800 layout unchanged apart from the subnav now sitting flush.
- [ ] Screenshots captured to `/Users/pasitnusso/OpenBot/Shared/screenshots/joy-design-subnav-fix/` (5 files named in the request).
