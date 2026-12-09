# F-121 plan

1. Measure current topbar/subnav/menu-button geometry at 1280x800, 390x844, 375x667, 360x640 (Playwright probe).
2. Add `--hub-topbar-height` / `--apple-subnav-height` on `:root`, redefine per breakpoint; drive `.topbar` height and `.apple-subnav` top from them.
3. Small-screen rules for `.apple-subnav__*`; fixed 44x44 `.mobile-menu-btn`.
4. `scroll-margin-top` on `.apple-scene`.
5. Playwright assertions in `apps/storybook-hub/tests/apple-narrative-and-heroes.spec.ts` (4 viewports).
6. Screenshots -> /Users/pasitnusso/OpenBot/Shared/screenshots/joy-design-subnav-fix/.
7. design-brief.md + critique.md, reviewer, psrw ship (no promote).
