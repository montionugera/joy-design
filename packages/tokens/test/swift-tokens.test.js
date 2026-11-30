import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const scriptPath = path.join(__dirname, "../scripts/gen-swift-tokens.mjs");
const generatedPath = path.join(
  __dirname,
  "../../swift/Sources/JoyDesign/JoyTokens.g.swift",
);

test("Swift token generator produces JoyTokens.g.swift and passes --check", () => {
  execFileSync("node", [scriptPath, "--check"], { stdio: "pipe" });
  assert.ok(fs.existsSync(generatedPath), "JoyTokens.g.swift must exist");
  const content = fs.readFileSync(generatedPath, "utf8");
  assert.ok(
    content.includes("public enum JoyColorRamps"),
    "must emit JoyColorRamps",
  );
  assert.ok(
    content.includes("public struct JoyThemeTokens: Sendable"),
    "must emit JoyThemeTokens",
  );
  assert.ok(
    content.includes("public enum JoyDesign"),
    "must emit JoyDesign namespace",
  );
  assert.ok(
    content.includes("public static let modernLight = JoyThemeTokens("),
    "must emit JoyThemeTokens.modernLight",
  );
  assert.ok(
    content.includes("public static let modernDark = JoyThemeTokens("),
    "must emit JoyThemeTokens.modernDark",
  );
  assert.ok(
    content.includes(
      "public static func modern(isDark: Bool = false) -> JoyThemeTokens",
    ),
    "must emit JoyThemeTokens.modern(isDark:)",
  );
  assert.ok(
    content.includes("public struct JoyModernModeTokens: Sendable"),
    "must emit JoyModernModeTokens",
  );
  assert.ok(
    content.includes("public enum JoyModernTokens"),
    "must emit JoyModernTokens",
  );
  for (const hexLiteral of [
    "0xF3F5F9",
    "0x14253E",
    "0x4E5F7B",
    "0xD5DBE6",
    "0x0A121F",
    "0x111B2B",
    "0xEEF2F8",
    "0xA9B4C6",
    "0x223250",
    "0xDAB362",
    "0xF4E6CA",
    "0x150B00",
    "0xA5802B",
    "0xAE7D0E",
    "0xE0B03A",
    "0xF0CC7A",
    "0xB8892B",
    "0x306D35",
    "0xAD4A00",
    "0x9F3331",
    "0x2C6193",
    "0x93C794",
    "0xF2884A",
    "0xFB9890",
    "0x8FBCEB",
    "0x0B1226",
    "0x101B38",
    "0x2A2014",
    "0x4A2A14",
    "0xC7743F",
    "0xF2C078",
    "0xFBF3E9",
  ]) {
    assert.ok(
      content.includes(`Color(joyHex: ${hexLiteral})`),
      `JoyTokens.g.swift must emit ${hexLiteral}`,
    );
  }
});

test("JoyDesign namespace is generated from tokens.json with no off-brand gold", () => {
  const tokens = JSON.parse(
    fs.readFileSync(path.join(__dirname, "../src/tokens.json"), "utf8"),
  );
  const content = fs.readFileSync(generatedPath, "utf8");
  const block = content.slice(
    content.indexOf("public enum JoyDesign {"),
    content.indexOf("public enum Space"),
  );
  const resolve = (v) => {
    const m = /^\{(.+)\}$/.exec(v);
    if (!m) return v;
    const node = m[1].split(".").reduce((o, k) => o[k], tokens);
    return resolve(node.value);
  };
  const hex = (v) => "0x" + resolve(v).slice(1).toUpperCase();
  const dark = tokens.semantic.dark;
  const line = (name, h) =>
    new RegExp(`static let ${name}\\s*= Color\\(joyHex: ${h}\\)`);

  for (const banned of ["0xFFD700", "0xFFE24D", "0xE6C200"]) {
    assert.ok(!content.includes(banned), `${banned} must be absent`);
  }
  for (const step of ["400", "500", "600"]) {
    assert.match(
      block,
      line(`gold${step}`, hex(tokens.color.gold[step].value)),
    );
  }
  for (const step of ["950", "900", "800", "700", "600", "500"]) {
    assert.match(
      block,
      line(`navy${step}`, hex(tokens.color.navy[step].value)),
    );
  }
  assert.match(block, line("gold500", hex("{color.gold.500}")));
  assert.match(block, line("primary", hex(dark.accent.default.value)));
  assert.match(block, line("focusRing", hex(dark.border.focus.value)));
  assert.match(block, line("background", hex(dark.surface.canvas.value)));
  assert.match(block, line("onPrimary", hex(dark.text["on-accent"].value)));

  const colorsMap = {
    background: dark.surface.canvas,
    surface: dark.surface.card,
    surfaceVariant: dark.surface.raised,
    well: dark.surface.sunken,
    primary: dark.accent.default,
    primaryHover: dark.accent.hover,
    primaryPressed: dark.accent.active,
    onPrimary: dark.text["on-accent"],
    secondary: dark.accent.active,
    secondaryHover: dark.accent.hover,
    textPrimary: dark.text.primary,
    textSecondary: dark.text.secondary,
    textMuted: dark.text.muted,
    textDisabled: dark.text.disabled,
    border: dark.border.default,
    borderStrong: dark.border.strong,
    focusRing: dark.border.focus,
  };
  for (const [name, tok] of Object.entries(colorsMap)) {
    assert.match(block, line(name, hex(tok.value)), `Colors.${name}`);
  }
  const statusMap = {
    success: "success-fg",
    danger: "danger-fg",
    warn: "warning-fg",
    info: "info-fg",
  };
  for (const [name, key] of Object.entries(statusMap)) {
    assert.match(
      block,
      line(name, hex(dark.status[key].value)),
      `Palette.${name}`,
    );
  }

  const allowed = new Set();
  const collect = (o) => {
    for (const v of Object.values(o)) {
      if (v && typeof v === "object") {
        if (typeof v.value === "string") allowed.add(hex(v.value));
        collect(v);
      }
    }
  };
  collect(tokens.color);
  collect(tokens.semantic.dark);
  const literals = block.match(/0x[0-9A-F]{6}/g) ?? [];
  assert.ok(literals.length > 0);
  for (const lit of literals)
    assert.ok(allowed.has(lit), `${lit} not derived from tokens.json`);
});

test("JoyBadge tones keep AA contrast on dark surfaces and gold outranks bronze", () => {
  const generated = fs.readFileSync(generatedPath, "utf8");
  const components = fs.readFileSync(
    path.join(__dirname, "../../swift/Sources/JoyDesign/JoyComponents.swift"),
    "utf8",
  );
  const hexOf = (re, src = generated) => parseInt(re.exec(src)[1], 16);
  const palette = (name) =>
    hexOf(
      new RegExp(`static let ${name}\\s*= Color\\(joyHex: 0x([0-9A-F]{6})\\)`),
      generated.slice(generated.indexOf("public enum JoyDesign {")),
    );
  const toneSource = (tone) =>
    new RegExp(`case \\.${tone}:\\s*return (\\w+)\\.(\\w+)`).exec(components);
  const colorOf = (tone) => {
    const [, ns, name] = toneSource(tone);
    if (ns === "JoyColorRamps")
      return hexOf(
        new RegExp(
          `static let ${name}\\s*= Color\\(joyHex: 0x([0-9A-F]{6})\\)`,
        ),
      );
    return palette(name);
  };
  const lum = (h) => {
    const [r, g, b] = [16, 8, 0].map((s) => {
      const v = ((h >> s) & 255) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const blend = (f, b) =>
    [16, 8, 0].reduce(
      (acc, s) =>
        acc |
        (Math.round(((f >> s) & 255) * 0.16 + ((b >> s) & 255) * 0.84) << s),
      0,
    );
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  const surfaces = ["background", "surface"].map(palette);
  const primary = palette("primary");
  assert.equal(
    colorOf("gold"),
    primary,
    ".gold must be the dark-surface brand accent",
  );
  assert.ok(
    lum(colorOf("gold")) > lum(colorOf("bronze")),
    ".gold must outrank .bronze",
  );
  for (const tone of [
    "gold",
    "bronze",
    "success",
    "danger",
    "warn",
    "info",
    "neutral",
  ]) {
    const fg = colorOf(tone);
    for (const surface of surfaces) {
      assert.ok(
        ratio(fg, blend(fg, surface)) >= 4.5,
        `${tone} badge contrast on #${surface.toString(16)}`,
      );
    }
  }
});
