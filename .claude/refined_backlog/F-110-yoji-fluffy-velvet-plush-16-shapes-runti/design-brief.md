# Design Brief: F-110 Yoji plush finish, 16 shapes, `/rig` entry, warm acoustic SFX (`I-121`)

- **Source:** TASK-PATTY-JOYDESIGN-YOJI-PLUSH-030 (`OpenBot/Shared/briefs/patty-joydesign-yoji-plush-030.md`), owner-approved fluffy masters (`yoji-fluffy-16-matrix-{light,dark}.png`) and velvet masters; restated in `spec.md`.
- **One golden picture per shape, tinted at runtime:** `finish="plush"` draws the shape's golden master as an SVG `<image>` through a per-instance `sRGB` filter: luma (0.36 R + 0.54 G + 0.10 B) → a 33-entry table built from 5 stops at luma anchors 0.24/0.44/0.64/0.82/0.98 (the approved playground formula). Palettes soft/vivid/cozy × colors honey/cobalt/violet/lime/coral, plus `#hex` (stops mixed from white/black). No per-color files.
- **Sets:** fluffy (16 shapes) and velvet (honey, capsule, cloud, drop, squircle); velvet on other shapes falls back to fluffy. App-wide default set/palette via `setYojiDefaults()`.
- **Flat stays the default** and downloads no picture. A picture that fails to load renders the flat vector body (one dev warning per key).
- **16 flat shapes:** 11 new bodies traced from the fluffy masters (convex shapes from the outline's convex hull; octopus/star at 64 points), IoU ≥ 0.985 vs the masters, so flat and plush share an outline and the same face box.
- **Face:** the existing cream eyes + ink drop shadow sit on top; on plush the shadow drops to 0.3 so it reads as fur shade, not a sticker.
- **Sizes:** 256px (Q90) up to 128 CSS px, 512px @2x (Q86) above; Swift 384px 8-bit masters in `Bundle.module`, same tint tables (CPU LUT).
- **A11y:** unchanged rules (label → `role="img"`, empty → decorative); new `decorative` prop; `/rig` is decorative when unlabeled.
- **Sound:** five warm acoustic UI cues (tap 60ms, card_select 110ms, card_flip 175ms, wrong 220ms, milestone 740ms), source "Original".
