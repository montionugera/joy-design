# Slice 1: component a11y, TreeSelect effect loops, dark select chevron Implementation Plan

Executed as a wave-team run (`.claude/team-org.json`), single-worktree mode; lanes never commit, the integrator commits per lane.

1. **Contract freeze (orchestrator):** `--joy-select-chevron-svg` name and value shape; combobox `aria-label`/`aria-labelledby` props with defaults "Select time" / "Select option" / "Select tree node"; TimePicker/Cascader panels = `role="group"` of per-column `role="listbox"` of `role="option"`.
2. **Wave 1a, tokens-brand (sonnet):** chevron var per theme/preset/genre block from `text-muted` (fallback `text-secondary` below 3:1); `componentStyles` references the var; rebuild `dist/theme.css`. Verify: `pnpm --dir packages/tokens test && bash scripts/lint-colors.sh`.
3. **Wave 1b, web-components (opus):** TreeSelect `untrack` guards; DatePicker wrapper ignores Enter/Space from nested buttons; picker ARIA contract in both twins; DOM tests. Verify: svelte + react tests, `node scripts/parity-check.mjs`.
4. **Wave 2, storybook-hub (sonnet):** hub demos mirror the contract; axe surfaces for TimePicker/Cascader/TreeSelect (open + closed); light/dark chevron contrast spec. Verify: `node apps/storybook-hub/build.js && pnpm --dir apps/storybook-hub test:a11y`.
5. **Falsifier (fable, VETO):** open defect scan; one fix round for its finding (TreeSelect search inside `role="tree"`).
6. **Integration:** Gate 1 `scripts/precheck.sh`, Gate 2 `scripts/integration.sh`, `psrw ship --no-deploy`.
