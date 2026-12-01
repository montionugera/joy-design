---
title: "Publish @montionugera packages to GitHub Packages only (drop npmjs.org)"
id: F-106
status: refined
from_idea: I-117
---

# Publish @montionugera packages to GitHub Packages only (drop npmjs.org)

Source: owner approval 2026-12-01 (relayed by Orbi), brief `~/OpenBot/Shared/platform/briefs/joy-design-ghpkg-only.md`.

## Problem

`publish.yml` packs two tarball sets and publishes every package twice: GitHub Packages
(built-in token) and npmjs.org (OIDC trusted publishing). The owner wants one registry:
GitHub Packages (`https://npm.pkg.github.com`).

## Why now

Owner decision. The npmjs.org path carries extra surface (OIDC `id-token: write`, an npm
upgrade, a publishConfig rewrite) for a registry no longer wanted.

## Sketch

- `publish.yml`: pack only the `github/` set, drop the npmjs set, rewrite, dry-run branch,
  `id-token: write`, the second setup-node, the npm>=11.5 install and the npmjs publish step.
  Keep main-only, dry run, tarball registry assertion, skip-already-published, concurrency.
  Rename to "Publish packages to GitHub Packages".
- Contract tests (`scripts/test/publish-contract.test.mjs`, `packages/mascots/test/publish-workflow.test.js`)
  assert one set and no npmjs path.
- Docs: README, package READMEs, AGENTS.md, PROVENANCE: consumer `.npmrc` uses the
  token env var already in use, `JOYMIFY_PACKAGES_READ_TOKEN` (owner `~/.npmrc`, play-joymify);
  inside Actions, setup-node's `NODE_AUTH_TOKEN`. A classic PAT with `read:packages`, or the
  Actions `GITHUB_TOKEN`. npmjs.org is no longer published to; versions already there stay.
- Nothing on npmjs.org is unpublished or deprecated. No real publish.

## Acceptance criteria

- [ ] `publish.yml` has no `npmjs`, `registry.npmjs.org`, `id-token` or trusted-publishing text; the publish job permissions are `contents: read`, `packages: write`.
- [ ] `node --test scripts/test/publish-contract.test.mjs` and the mascots publish-workflow test pass and assert a single GitHub Packages tarball set.
- [ ] `actionlint .github/workflows/publish.yml` passes.
- [ ] `git grep -n 'registry.npmjs.org'` outside `.claude/` backlog history and `CHANGELOG` returns nothing.
- [ ] README consumer setup shows `@montionugera:registry=https://npm.pkg.github.com` and `//npm.pkg.github.com/:_authToken=${JOYMIFY_PACKAGES_READ_TOKEN}`, names the `read:packages` PAT / Actions `GITHUB_TOKEN`, and says npmjs.org is no longer published to.
- [ ] Gate 1 and Gate 2 pass.
