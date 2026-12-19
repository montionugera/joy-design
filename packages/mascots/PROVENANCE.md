# @montionugera/joy-mascots - Provenance

## 1. What this is
The Joymify mascot family as pictures: Yoji, Pico, Luna, Rex, Mochi, Zing, Byte, five poses each (idle, cheer, thinking, try-again, sleepy), with a Svelte 5 and a React 19 `Mascot` component.

## 2. Source of the art
The characters were designed by the owner of Joymify. The pictures were redrawn in ChatGPT from the owner's character sheet on 2026-11-05, then cut into poses by `crop_mascots.py` (Joy-Quest idea I-015) and converted to WebP at 256 px and 512 px by `scripts/build-assets.mjs`. The characters are original to Joymify; they are not Duolingo characters and copy no other product's mascot.

## 3. Licence
The art belongs to the owner of Joymify. All rights reserved. The pictures are published publicly in this package (GitHub Packages; earlier versions also on npmjs.org) so Joymify apps can install them; publishing does not grant any licence to copy, resell or reuse them elsewhere. The package code (components, data, scripts) is under the same terms. No third-party code or art is bundled.

## 4. Yoji plush pictures (0.3.0)
The plush YojiRig pictures are original art owned by the owner of Joymify (all rights reserved, same terms as section 3). They were generated at no cost in ChatGPT (`gpt-image`, ChatGPT Web) on 2026-12-03 from Umi's eyeless briefs (TASK-DESIGN-YOJI-PLUSH) and approved by the owner at Gate B the same day:
- **fluffy** (16 shapes: honey, capsule, cloud, drop, squircle, circle, pebble, triangle, hexagon, square, diamond, pentagon, ghost, jelly, octopus, star): golden pom-pom plush masters, 512px, from the owner's reference.
- **velvet** (5 shapes: honey, capsule, cloud, drop, squircle): micro-velvet plush masters, 1024px.

Each picture is one golden master with no eyes, mouth or accessories; the vector eyes and the color are added at runtime. `scripts/build-plush-assets.mjs` converts the masters with sharp into `assets/yoji-<set>-<shape>.webp` (256px, WebP Q90) and `@2x.webp` (512px, Q86), and into 384px 8-bit PNGs for the Swift package (`packages/swift/Sources/JoyDesign/Resources/Plush`). The vector bodies of the 11 new shapes were traced from the fluffy masters by `scripts/trace-bodies.mjs`, so flat and plush share a silhouette.

## 5. Fluffy Yoji 3D (0.4.0, mouthless rig 0.4.1, cute overhaul 0.4.2)
`assets-3d/YojiFluffy.glb` (and the matching `.usdz` in the Swift package) is the owner's art, all rights reserved, same terms as section 3. It was produced in the asset-studio 3D pipeline from the fluffy Yoji design and passed the independent Audy check (PASS 4ca12c9f). The model has 11,320 triangles, 7 joints, 6 morph targets (mouthless: eyes and blush only, per the owner's standing rule) and 4 clips (idle_loop, thinking_loop, cheer_oneshot, try_again_oneshot); `assets-3d/yoji-fluffy-clips.json` holds the clip timings that `src/yoji-3d.js` mirrors. It ships through the `./3d` entry. The 0.4.2 rig is the cute overhaul mouthless re-cut from asset-studio release/1.23 @ a3bcb6fe (F-127), which passed Umi Gate C at 9.1/10 (9.2/10 Technical, 8.9/10 Canonical option-c.png match, GO).

## 6. Mouthless 2D Yoji sprites (0.4.3)
The 10 2D Yoji WebP sprites (`assets/yoji-{idle,cheer,thinking,try-again,sleepy}{,@2x}.webp`, 256 px and 512 px) were refreshed in 0.4.3 (F-130) to the mouthless 2D set per the owner's standing rule. They are original Joymify art owned by the owner of Joymify (all rights reserved, same terms as section 3) and passed Umi Independent Visual QA (GO, `cd474185-c26b-4968-867b-bf4ee57002ca`, Technical PASS and Canonical PASS across all 5 poses).
