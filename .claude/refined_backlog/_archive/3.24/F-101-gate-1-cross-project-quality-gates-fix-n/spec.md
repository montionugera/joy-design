---
title: "Gate 1: cross-project quality gates (fix needs a test), warn mode"
id: F-101
status: refined
from_idea: I-112
---

# Gate 1: cross-project quality gates (fix needs a test), warn mode

## Problem

A `fix:` commit can ship with no new or changed test, so the same bug can come back unseen.
joy-companion piloted three central gates; the owner ordered them applied to every project (2026-11-29).

## Why now

The central scripts exist and are self-tested (`~/.claude/scripts/quality-gates/`, 155 cases). fact-board F-069 is the reference.

## Sketch

- Copy the four central scripts byte for byte into `scripts/quality-gates/`.
- `scripts/precheck.sh` runs the self-test (blocking) and `qg-bugfix-needs-test.sh` in warn mode against
  `git merge-base HEAD release/<version>`, with `--exempt-file scripts/quality-gates/fix-exempt.txt`.
- Not wired here: the message-type gate (joy-design has no shared producer/consumer message contract; see the type-gate candidate check) and the
  log scan (a design system has no app log file).

## Acceptance criteria

- [ ] A1: `scripts/quality-gates/{qg-bugfix-needs-test,qg-contract-coverage,qg-log-scan,test-quality-gates}.sh` are byte-identical to `~/.claude/scripts/quality-gates/` (`cmp`).
- [ ] A2: `scripts/quality-gates/test-quality-gates.sh` ends with `155 passed, 0 failed` and Gate 1 fails if it fails.
- [ ] A3: Gate 1 runs `qg-bugfix-needs-test.sh` with `QG_MODE=warn`; a `fix:` commit with no test file prints `WARN (1)` and Gate 1 still passes.
- [ ] A4: The same commit with `QG_MODE=block` makes the gate script exit 1 (shown once by hand, not wired).
- [ ] A5: `README.md` names the gate, its warn mode and the exempt file.
