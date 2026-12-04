# Design Brief: F-113 Hub Yoji runtime cache-bust + Umi 3.30 Hub polish (`I-124`)

- **Source:** `OpenBot/Shared/platform/briefs/task-design-hub-331-polish-cachebust.md` (team_tasks #95; Umi visual sign-off; Audy seq 384 cache note; Umi msg `6dfc1729` polish notes). Restated in `spec.md`.
- **Cache-bust:** `/design/yoji/*.js` keep `expires 1y`; URLs carry `?v=<first 8 hex of sha256 of the served bytes>`. rig.js's own relative imports are rewritten at build time so a change to any runtime file changes the URL the page imports. Content hash beats the release number: `last_promoted_version` lags the in-flight release and hotfixes never bump it.
- **Playground palette:** palettes tint plush pictures only, so on `finish="flat"` the `palette` select is disabled and described by a visible note "Palette applies to the plush finish."; switching to plush enables it.
- **Plush captions:** the two Plush-box table captions sit above their scroll box as text, named to the table via `aria-labelledby`, so `(5 shapes)` never clips at 390px.
- **Scroll edge:** at <= 640px a sideways scroll box shows a soft edge shadow only on a side with hidden content (background-attachment local covers over scroll shadows, token colors).
- **Chevron:** the Playground native select chevron is a masked pseudo-element filled with `--joy-text-secondary`, so it reads on Quantum Dark (the shared data-URL chevron renders black on dark; root fix filed for tokens).
- **Thinking dots:** `.joy-yoji__bubble` thinking dots `--joy-text-muted` -> `--joy-text-secondary` (joy-mascots 0.3.2), matching the 3.30 zZz lift.
- **Strip:** the 16-shape strip is a uniform grid: 4x4 at <= 640px, 2x8 above.
- **Untouched:** every primitive component, tokens.json, the 10 visual-regression baselines.
