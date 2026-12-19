---
title: "Refresh 2D Yoji sprites to mouthless set and bump joy-mascots to 0.4.3"
id: F-130
status: refined
from_idea: I-141
---

# Refresh 2D Yoji sprites to mouthless set and bump joy-mascots to 0.4.3

## Problem

The 10 legacy 2D Yoji WebP sprites in `packages/mascots/assets/` (`yoji-{idle,cheer,thinking,try-again,sleepy}{,@2x}.webp`) still show the smiling mouth, violating the owner's mouthless Yoji standing rule and blocking `joy-quest` `#739` (P1 HOLD).

## Why now

The Umi-verified mouthless 2D Yoji sprite set passed Independent Visual QA (`GO`, msg `cd474185-c26b-4968-867b-bf4ee57002ca`) and Audy Tier-2 Preflight (`PASS 7f960e4d-377b-4633-bdf2-636b880de906`). Shipping `@montionugera/joy-mascots` `0.4.3` unblocks `joy-quest` `#739`.

## Sketch

1. Copy the 10 mouthless WebPs verbatim into `packages/mascots/assets/` and verify exact SHA-256 parity.
2. Bump `@montionugera/joy-mascots` from `0.4.2` to `0.4.3` in `packages/mascots/package.json`, `packages/mascots/test/package.test.js`, and `scripts/test/publish-contract.test.mjs`.
3. Add a `0.4.3` provenance note to `packages/mascots/PROVENANCE.md` preserving all existing assertions and avoiding the word `private`.
4. Add an exact 10-file mouthless SHA-256 regression assertion to `packages/mascots/test/assets.test.js`.

## Acceptance criteria

- [ ] All 10 `packages/mascots/assets/yoji-{idle,cheer,thinking,try-again,sleepy}{,@2x}.webp` files match the exact Umi-verified mouthless SHA-256 digests in both `packages/mascots/assets/` and inside the packed `montionugera-joy-mascots-0.4.3.tgz` tarball.
- [ ] `@montionugera/joy-mascots` version is bumped to `0.4.3` with `packages/mascots/PROVENANCE.md`, `packages/mascots/test/package.test.js`, `packages/mascots/test/assets.test.js`, and `scripts/test/publish-contract.test.mjs` updated.
- [ ] `pnpm --dir packages/mascots test`, `pnpm --dir packages/mascots check`, Gate 1 (`scripts/precheck.sh`), `icons`/`react`/`mascots` builds, `scripts/test/consumer-smoke.sh`, and Gate 2 (`scripts/integration.sh`) all pass with 0 failures and clean `git status --porcelain`.
- [ ] PR `release/3.45 -> main` is opened and stops before merging or creating/pushing tag `packages-v0.4.3`.
