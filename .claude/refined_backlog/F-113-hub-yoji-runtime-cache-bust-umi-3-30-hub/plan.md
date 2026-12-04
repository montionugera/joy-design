# Hub Yoji runtime cache-bust + Umi 3.30 Hub polish Implementation Plan

Executed as one wave-team wave (`.claude/team-org.json`), contract frozen in `spec.md` D1-D6, base `9c8af6a7`.

1. **Wave 1 (parallel lanes, single worktree, no lane commits)**
   - `mascots-media` (opus): `mascot.css` bubble thinking dots `--joy-text-muted` -> `--joy-text-secondary`; `package.json` 0.3.1 -> 0.3.2; CSS test first. Verify `pnpm --dir packages/mascots test`.
   - `storybook-hub` (sonnet): D1 content-hash cache-bust, D2 palette disabled on flat, D3 captions out of scroll + 640px scroll-edge shadows, D4 Playground chevron mask, D5 4x4 / 2x8 strip grid; failing Playwright assertions in `yoji-live.spec.ts` first. Verify `node apps/storybook-hub/build.js` + `yoji-live` / `mascots` specs.
   - Post-lane `validate_org.py check-diff` per lane.
2. **Wave 1b (integrator):** `publish-contract.test.mjs` lock 0.3.2, README heading, `docs/superpowers/ideas.md` deferrals, design-brief / critique; `bash scripts/precheck.sh`; one commit per logical unit.
3. **Falsifiers (VETO):** code falsifier (`aios-falsifier`, fable) on the full diff + spec; visual falsifier (independent, fable) on 390x844 / 1280x800 Joy Classic Light + Quantum Dark screenshots + `test:visual` / `test:a11y`. One fix round max.
4. **Ship:** `psrw ship --no-deploy`; in `_release`: Gate 2, `consumer-smoke`, `swift test`; screenshots + manifest to `OpenBot/Shared/platform/briefs/F-113-hub-331-polish/screenshots/`. HOLD promote / publish / deploy for Umi.
