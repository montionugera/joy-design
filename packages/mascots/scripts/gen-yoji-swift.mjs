#!/usr/bin/env node
// F-108: bakes the YojiRig geometry and timing from src/yoji-rig.js + src/yoji-motion.js into Swift,
// so YojiRigView draws the same paths as the web rig. `--check` fails when the committed file is stale.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  SHAPES,
  EYE_PRESETS,
  MOODS,
  MOOD_EYES,
  MOOD_ACCESSORY,
  BODIES,
  EYES,
  ZZ,
  SPARKLES,
  COLORS,
  PALETTES,
  VELVET_SHAPES,
  TINT_STOPS,
  tintTable,
  rigModel,
} from "../src/yoji-rig.js";
import * as motion from "../src/yoji-motion.js";

const here = path.dirname(fileURLToPath(import.meta.url));
export const target = path.resolve(
  here,
  "../../swift/Sources/JoyDesign/YojiRigGeometry.g.swift",
);

const q = (s) => JSON.stringify(s);
const num = (n) => (Number.isInteger(n) ? `${n}.0` : String(n));

export function generate() {
  const bodies = SHAPES.map((s) => {
    const b = BODIES[s];
    return `        ${q(s)}: Body(path: ${q(b.d)}, shine: ${q(b.shine)}, faceX: ${num(b.face.x)}, faceY: ${num(b.face.y)}, faceSize: ${num(b.face.s)}),`;
  });
  const eyes = EYE_PRESETS.map(
    (e) =>
      `        ${q(e)}: [${EYES[e].map((eye) => `Eye(isLine: ${eye.kind === "line"}, path: ${q(eye.d)})`).join(", ")}],`,
  );
  const tints = PALETTES.flatMap((p) =>
    COLORS.map((c) => {
      const t = tintTable(TINT_STOPS[p][c]);
      const row = (v) =>
        `[${v
          .split(" ")
          .map((x) => num(Number(x)))
          .join(", ")}]`;
      return `        ${q(`${p}/${c}`)}: [${row(t.r)}, ${row(t.g)}, ${row(t.b)}],`;
    }),
  );
  const eyeTones = [
    ...COLORS.map((c) => [`flat/${c}`, { color: c, finish: "flat" }]),
    ...PALETTES.flatMap((p) =>
      COLORS.map((c) => [
        `${p}/${c}`,
        { color: c, finish: "plush", palette: p },
      ]),
    ),
  ].map(([k, props]) => `        ${q(k)}: ${q(rigModel(props).eyeTone)},`);
  const moodEyes = MOODS.map((m) => `        ${q(m)}: ${q(MOOD_EYES[m])},`);
  const moodAccessory = Object.entries(MOOD_ACCESSORY).map(
    ([m, a]) => `        ${q(m)}: ${q(a)},`,
  );
  const timing = [
    "BLINK_MIN_MS",
    "BLINK_MAX_MS",
    "BLINK_MS",
    "DOUBLE_BLINK_CHANCE",
    "DOUBLE_BLINK_GAP_MS",
    "SACCADE_MIN_MS",
    "SACCADE_MAX_MS",
    "GAZE_MAX",
    "GLANCE_MIN_DEG",
    "GLANCE_MAX_DEG",
    "GLANCE_HOLD_MS",
    "HOP_MS",
    "MORPH_MS",
    "BREATHE_MS",
  ].map(
    (k) =>
      `    static let ${k.toLowerCase().replace(/_(\w)/g, (_, c) => c.toUpperCase())}: Double = ${num(motion[k])}`,
  );
  return `// GENERATED CODE - DO NOT MODIFY BY HAND
// Source: packages/mascots/src/yoji-rig.js, packages/mascots/src/yoji-motion.js
// Generator: packages/mascots/scripts/gen-yoji-swift.mjs

enum YojiRigGeometry {
    struct Body {
        let path: String
        let shine: String
        let faceX: Double
        let faceY: Double
        let faceSize: Double
    }

    struct Eye {
        let isLine: Bool
        let path: String
    }

    static let bodies: [String: Body] = [
${bodies.join("\n")}
    ]

    static let eyes: [String: [Eye]] = [
${eyes.join("\n")}
    ]

    static let moodEyes: [String: String] = [
${moodEyes.join("\n")}
    ]

    static let moodAccessory: [String: String] = [
${moodAccessory.join("\n")}
    ]

    static let zz: [String] = [${ZZ.map(q).join(", ")}]
    static let sparkles: [String] = [${SPARKLES.map(q).join(", ")}]

    /// Plush shapes that have a velvet picture; the rest use fluffy.
    static let velvetShapes: Set<String> = [${VELVET_SHAPES.map(q).join(", ")}]

    /// Plush tint, keyed "palette/color": R, G and B tables of 33 entries mapping luminance 0...1
    /// (0.36 R + 0.54 G + 0.10 B of the golden master) to the color ramp, like the web feComponentTransfer.
    static let tintTables: [String: [[Double]]] = [
${tints.join("\n")}
    ]

    /// Eye polarity keyed "flat/color" or "palette/color": "ink" eyes on light faces, "cream" on dark ones.
    static let eyeTones: [String: String] = [
${eyeTones.join("\n")}
    ]
}

enum YojiTiming {
${timing.join("\n")}
}
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const code = generate();
  if (process.argv.includes("--check")) {
    if (fs.readFileSync(target, "utf8") !== code) {
      console.error(
        `${target} is stale: run node packages/mascots/scripts/gen-yoji-swift.mjs`,
      );
      process.exit(1);
    }
  } else {
    fs.writeFileSync(target, code);
    console.log(`Generated ${target}`);
  }
}
