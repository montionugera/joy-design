import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import { generate, target } from "../scripts/gen-yoji-swift.mjs";

test("YojiRigGeometry.g.swift equals the generator output (edit yoji-rig.js / yoji-motion.js, then regenerate)", () => {
  assert.strictEqual(
    fs.readFileSync(target, "utf8"),
    generate(),
    "run node packages/mascots/scripts/gen-yoji-swift.mjs and commit the result",
  );
});
