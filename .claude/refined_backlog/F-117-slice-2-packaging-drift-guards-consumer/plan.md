# Slice 2: packaging drift guards, consumer smoke barrel checks, parity hardening, version bumps Implementation Plan

Integrator lane only (scripts/**, .github/**, package.json versions); single worktree, one commit per section.

1. **Drift guard + bumps (lockstep):** `ci.yml` Build & Check checkout `fetch-depth: 0`; `PUBLISHED` gains `sources` and the new versions; `assertNoVersionDrift` (shallow fail-closed, `git log -G` candidates confirmed by parsed JSON version, `bump..HEAD` shipped-source commits must be empty); negative tests: synthetic repo (unbumped src FAIL, reformat-only not a bump, bump PASS), shallow clone FAIL, real `e4951cf3` icons drift FAIL. Bump icons 0.3.1, tokens 0.3.2, react/svelte 0.3.3 in the same commit. Verify: `node --test scripts/test/publish-contract.test.mjs`.
2. **Parity hardening:** `namedBody` skips quoted strings (no 4000-char cap); unknown `LEGACY_ARIA_WAIVERS` component names throw. Regression tests fail on the old code first. Verify: `node --test scripts/test/parity-check.test.mjs && node scripts/parity-check.mjs`.
3. **Consumer smoke:** react/svelte tarballs pin workspace icons/tokens versions; `Object.keys(barrel)` retained in the React App SSR bundle and the Svelte `vite build --ssr` entry and equal to the package's key count; SoundTile + SoundController rendered unbundled and bundled. Verify: `./scripts/test/consumer-smoke.sh`, then clean `git status`.
4. **Gates:** `bash scripts/precheck.sh`, `bash scripts/integration.sh`, `psrw ship --no-deploy`. Stop before promote and before tag `packages-v0.3.3`.
