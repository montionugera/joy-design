# Design Brief: F-120 v3.35 pre-promote polish (`I-131`)

- **Source:** Umi Gate C on F-119 returned PASS WITH NOTES (Linear light and unlocked dark tokens approved); five notes fixed before Audy §4 Result Audit.
- **Colour lock:** light colorblind fin-down darkens `#b84200` -> `#a63a00` (5.02:1 on clay-court sunken, 5.82:1 on its `#fdf0e6` bg, 6.51:1 on white); all fin fgs, default and colorblind, are now held to >= 4.5:1 on every preset's canvas/card/sunken.
- **Colorblind scoping:** `data-fin-mode="colorblind"` set on an ancestor now reaches nested `[data-theme="dark"]` and `[data-theme="light"]` containers.
- **TimePicker trigger:** native `<button type="button" role="combobox">` so a `<label for>` (FormItem) focuses/opens it; a button reset keeps the input look and the rounded focus ring identical to F-119.
- **Hub copy:** fin samples use a true minus (U+2212), tabular numerals and no wrapping, so DOWN/SHORT read as negative and stay on one line at 1280.
- **Source of truth:** `ramps.mjs` again generates all of `tokens.json` (strict parity test restored).
