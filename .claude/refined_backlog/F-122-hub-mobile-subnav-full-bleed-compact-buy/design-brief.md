# F-122 design brief
Scope: apps/storybook-hub/build.js CSS only (Apple landing phone chrome).
- Subnav full-bleed on <=767px via --hub-content-pad-top/-x negative margins (portal-mode overrides to 16/12px), width auto, zero overflow.
- Buy pill 36px visual in a 56px bar; ::after inset -4px -2px gives a 44px hit box. --apple-subnav-height 60px override removed; theme.css untouched.
- <=480px: hero CTAs stacked, max 320px, nowrap; H1 text-wrap: balance. Badge hide breakpoint tightened 360px -> 340px (fits at 360, overflow 0).
Visual checks: 390x844 top/scrolled, 375x667, 360x640, 1280x800, hub home 390x844 in /Users/pasitnusso/OpenBot/Shared/screenshots/joy-design-subnav-polish/.
