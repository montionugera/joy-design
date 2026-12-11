# F-128 critique — Yoji 3D warm lighting + PBR (joy-design 0.4.5)

## Measured (RealityRenderer, 512x512, `.bgra8Unorm_srgb`, Apple-silicon Metal)
Brightness-windowed fur bands (p5–15 / p45–55 / p85–95), median saturation · hue · value:

| Rig | Clip | Shadow sat | Mid sat | Highlight sat | Hue | Mid value |
|---|---|---|---|---|---|---|
| Brief (3,800 lux), sheen as brief | idle | 0.88 | **0.69 ✗** | 0.57 | 35–43° | 0.47 (olive-brown) |
| **Shipped**: brief rig, sheen ½ sRGB | idle | 0.97 | 0.84 | 0.85 | 31–39° | 0.67 |
| Shipped | cheer | 0.97 | 0.84 | 0.85 | 31–39° | 0.68 |
| Alt: shipped ×1.6 (6,080 lux), not committed | idle | 0.96 | 0.81 | 0.81 | 32–41° | 0.80 |

Color-space audit: the sRGB render target applies one encode (a linear `.bgra8Unorm` target reads darker,
mid value 0.38), so there is no double-gamma washout. The chalky/olive cast came from the full-strength sheen lobe.

## Deviations from the brief
1. Plush sheen tint halved to (0.50, 0.45, 0.31) sRGB: the brief's (1.0, 0.90, 0.62) fails its own p50 band.
2. Body roughness sets `roughness.scale = 0.88` to keep `yoji_rough.jpg` bound (reviewer finding).

## Independent reviews
- Code reviewer (opus): one MEDIUM (roughness map dropped) fixed in b79d8e31; band-edge flake risk on other
  GPUs declined (band is spec authority's); Intel-Mac skip, white-pixel inclusion, comment fixes applied.
- Visual checker vs AppIcon-512@2x: technically clean (no mouth, clean alpha, glossy eyes, warm shadows);
  fidelity 4/10 — fur ~30% darker/more ochre than the icon, highlights never reach golden cream.

## Open call for Umi
Brightness: adopt the ×1.6 alt rig (PNGs in `reviews/joy-design-0.4.5-yoji/alt-1.6x-6080lux/`), raise albedo,
or add a warm rim for the fur fringe. Shipped code keeps the brief's 3,800 lux.

## Umi Gate C tweak (optC) — shipped values supersede the table above
Umi: optA (3,800 lux) rejected; optB (6,080 lux) 9.2 technical / 7.6 icon match, ~1 stop dark/ochre.
Applied: body tint (1.0, 0.97, 0.86); warm rig key (1.00, 0.97, 0.89), fill (1.00, 0.85, 0.56),
rim (1.00, 0.96, 0.80), bounce (1.00, 0.76, 0.38); sheen, roughness and eye gloss unchanged; mouthless.

Lux tuning (plain fur percentiles, idle / cheer):

| Total lux | V p10 | V p50 | V p90 | S p50 | RG clip | Verdict |
|---|---|---|---|---|---|---|
| 9,500 (4200/1850/2400/1050) | 0.75 / 0.76 | 0.92 / 0.93 | 0.965 / 0.965 | **0.744 / 0.745 ✗** | 0.14% / 0% | S < 0.75 → auto-tune |
| 8,360 (×0.88) | 0.71 / 0.73 | 0.89 / 0.89 | **0.937 / 0.937 ✗** | 0.756 / 0.757 | 0.06% / 0% | V p90 < 0.94 |
| **8,740 (×0.92): 3864/1702/2208/966** | 0.725 / 0.741 | 0.902 / 0.906 | 0.945 / 0.945 | 0.752 / 0.753 | 0.06% / 0% | all bands pass |

Exact shipped lux: **8,740**. Margins are thin (S p50 +0.002, V p90 +0.005); no single scale passes with more room,
so a further tint or albedo change is the lever if Umi wants headroom.
SceneKit fallback mirrors each light's raise: 1504 / 659 / 1116 / 407 at 4800 / 3800 / 5000 / 4200 K.
The test now asserts Umi's Gate C bands in place of the 0.78–0.88 windowed midtone band.
