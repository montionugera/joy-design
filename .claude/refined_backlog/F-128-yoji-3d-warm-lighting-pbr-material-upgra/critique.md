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
