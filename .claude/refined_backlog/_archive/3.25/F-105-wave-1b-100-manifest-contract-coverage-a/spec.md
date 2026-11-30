---
title: "Wave 1B: 100% manifest + contract coverage and joy-svelte publish readiness"
id: F-105
status: refined
from_idea: I-116
---

# Wave 1B: 100% manifest + contract coverage and joy-svelte publish readiness

Source brief (user-approved 2026-12-01): `~/OpenBot/Shared/platform/brief-joy-design-wave1b-manifests-svelte-ultracode.md`.

## Problem

- `manifests/` covers 34 of 105 public components; `packages/contracts/schemas/` covers 21. Agents and the Flutter
  twin have no machine-readable spec for the other ~70, and nothing fails when a new component ships without one.
- Existing manifests are never cross-checked against the code (a manifest prop can name a prop no twin has).
- `@montionugera/joy-svelte` has no README, and its packed tarball contents were never audited.

## Why now

Wave 1 modernize (F-103) landed; the UX audit (2026-11-30) flagged 34% coverage as the top agent-readiness gap.

## Sketch

- Inventory = every `.svelte` default export of `packages/svelte/src/lib/index.ts` plus every component of
  `packages/react/src/index.ts` (union by base name).
- `manifests/<kebab>.json` per component, existing conventions: `component`, `targets{react: "Joy<Name>"|false,
  svelte: "<Name>"|false, flutter: "Joy<Name>"|false}`, `props`, optional `variants/sizes/events/slots`.
  `flutter: false` when no Flutter widget exists (parity-check `checkManifests` honours false/"none" for Flutter
  the same way it already does for React/Svelte).
- `packages/contracts/schemas/<kebab>.contract.json` per component, schema v2 plus two additive top-level
  blocks: `a11y { role, keyboard[], aria[] }` and `tokens[]` (CSS custom properties the component binds).
  Existing Flutter contract tests keep reading `scenarios` unchanged.
- Gate: `scripts/test/manifest-coverage.test.mjs` (runs in Gate 1 step 2e) fails when an exported component lacks
  a manifest or contract, when a manifest prop is not declared by a targeted twin, when a contract scenario uses
  a prop/event the manifest lacks, or when a contract token is not defined in `packages/tokens/dist/theme.css`.
- joy-svelte: README (install, CSS import, Svelte 5 runes usage), `files` audit, `pnpm pack --dry-run`
  inventory. Keep the ship-source model (exports point at `src/lib/index.ts`). No live publish (R0).

## Acceptance criteria

- [ ] Every component exported by the Svelte or React entry has `manifests/<kebab>.json` and
      `packages/contracts/schemas/<kebab>.contract.json` (coverage 100%, gate test asserts it).
- [ ] Gate test fails (proved RED first) on: missing manifest, missing contract, manifest prop absent from a
      targeted twin, contract scenario prop/event absent from the manifest, undefined token.
- [ ] Every contract validates against `contract-schema-v2.json` (with the additive `a11y`/`tokens` blocks).
- [ ] `node scripts/parity-check.mjs --triplet` manifest checks do not FAIL on components with `flutter: false`.
- [ ] `packages/svelte/README.md` exists with install, CSS import and runes usage; `pnpm --filter
      @montionugera/joy-svelte check` and `test` pass with 0 errors.
- [ ] `pnpm pack --dry-run` in `packages/svelte` lists README, LICENSE, package.json and `src/lib/**` only; packed
      `package.json` has no `workspace:*` ranges.
- [ ] Gate 1 (`scripts/precheck.sh`) green; Flutter contract tests still pass where Flutter is installed.
