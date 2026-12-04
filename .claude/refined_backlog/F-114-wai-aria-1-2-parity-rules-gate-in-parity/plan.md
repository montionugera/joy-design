# WAI-ARIA 1.2 parity rules gate in parity-check.mjs Implementation Plan

Source brief: /Users/pasitnusso/OpenBot/Shared/platform/briefs/task-design-aria-parity-gate-wave-a.md (Wave A, integrator lane, scripts/ only).

1. Port `a11y_parity_audit.py` (RSI-2026-W49-umi-01) into `scripts/parity-check.mjs`: balanced-quote/brace tag scanner, attribute extractor, named-handler resolver, 5 rules, pair parity.
2. `LEGACY_ARIA_WAIVERS` keyed component -> framework -> rule -> count (13 findings, 6 components). Excess findings fail; unmatched waivers fail as stale (lane mode skips the cross-framework rule).
3. Wire into `runParityCheck` (twin and triplet; `--side` filters by framework; `--json` exposes `aria.{findings,waived,stale}`) and add `--no-waivers`.
4. Synthetic tests in `scripts/test/parity-check.test.mjs`: 5 rules, M1–M8, decoys, waiver count cap, stale fail-closed, side filtering, CLI `--no-waivers --json`. No live 13-count assertion.
5. README parity section. Verify: tests, `node scripts/parity-check.mjs` exit 0, `--no-waivers` exit 1 with 13 findings, Gate 1 on ship.
