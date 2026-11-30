import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isCheck = process.argv.includes('--check');
const tokensPath = path.join(__dirname, '../src/tokens.json');
const targetFile = path.join(__dirname, '../../swift/Sources/JoyDesign/JoyTokens.g.swift');

const tokens = JSON.parse(fs.readFileSync(tokensPath, 'utf8'));

function resolveRef(val, rootTokens) {
  if (typeof val !== 'string') return val;
  return val.replace(/\{([^}]+)\}/g, (_, refPath) => {
    const parts = refPath.split('.');
    let cur = rootTokens;
    for (const p of parts) {
      if (cur && typeof cur === 'object' && p in cur) {
        cur = cur[p];
      } else {
        throw new Error(`Unresolved token reference: {${refPath}}`);
      }
    }
    const raw = cur && typeof cur === 'object' && 'value' in cur ? cur.value : cur;
    return resolveRef(raw, rootTokens);
  });
}

function toSwiftColor(rawColor) {
  const str = String(rawColor).trim();
  if (str.startsWith('#')) {
    let hex = str.slice(1).toUpperCase();
    if (hex.length === 3) {
      hex = hex.split('').map(c => c + c).join('');
    }
    if (hex.length === 6) {
      return `Color(joyHex: 0x${hex})`;
    }
    if (hex.length === 8) {
      const r = hex.slice(0, 2);
      const g = hex.slice(2, 4);
      const b = hex.slice(4, 6);
      const a = (parseInt(hex.slice(6, 8), 16) / 255).toFixed(4);
      return `Color(joyHex: 0x${r}${g}${b}, alpha: ${a})`;
    }
  }
  const rgbaMatch = str.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([-\d.]+)\s*)?\)$/);
  if (rgbaMatch) {
    const rHex = parseInt(rgbaMatch[1], 10).toString(16).padStart(2, '0').toUpperCase();
    const gHex = parseInt(rgbaMatch[2], 10).toString(16).padStart(2, '0').toUpperCase();
    const bHex = parseInt(rgbaMatch[3], 10).toString(16).padStart(2, '0').toUpperCase();
    const a = rgbaMatch[4] !== undefined ? parseFloat(rgbaMatch[4]) : 1.0;
    if (a >= 0.999) {
      return `Color(joyHex: 0x${rHex}${gHex}${bHex})`;
    }
    return `Color(joyHex: 0x${rHex}${gHex}${bHex}, alpha: ${a})`;
  }
  throw new Error(`Unsupported color format for Swift: ${rawColor}`);
}

function capitalize(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function kebabToCamel(str) {
  return str.replace(/-([a-z0-9])/g, (_, ch) => ch.toUpperCase());
}

function parsePx(val) {
  const str = String(val).trim();
  if (str === '9999px') return 9999;
  const clampMatch = str.match(/^clamp\(\s*([\d.]+)rem/);
  if (clampMatch) {
    return Math.round(parseFloat(clampMatch[1]) * 16 * 1000) / 1000;
  }
  if (str.endsWith('rem')) {
    return Math.round(parseFloat(str) * 16 * 1000) / 1000;
  }
  return parseFloat(str);
}

// 1. Primitive Color Ramps from tokens.json
const primitiveLines = [];
for (const [rampName, rampObj] of Object.entries(tokens.color || {})) {
  if (rampName === 'status') {
    for (const [statusKind, statusSteps] of Object.entries(rampObj)) {
      for (const [step, token] of Object.entries(statusSteps)) {
        const val = resolveRef(token.value, tokens);
        const expr = toSwiftColor(val);
        primitiveLines.push(`    public static let status${capitalize(statusKind)}${step} = ${expr}`);
        primitiveLines.push(`    public static let ${statusKind}${step} = status${capitalize(statusKind)}${step}`);
      }
    }
  } else {
    for (const [step, token] of Object.entries(rampObj)) {
      const val = resolveRef(token.value, tokens);
      const expr = toSwiftColor(val);
      primitiveLines.push(`    public static let ${rampName}${step} = ${expr}`);
    }
  }
}

// 2. Semantic Light & Dark tokens from tokens.json
function extractSemantic(mode, presetKey = null) {
  const raw = tokens.semantic[mode];
  const overrides = presetKey ? (tokens.preset?.[presetKey]?.[mode] || {}) : {};
  const get = (group, key) => {
    const flatKey = `${group}-${key}`;
    if (flatKey in overrides) {
      return toSwiftColor(resolveRef(overrides[flatKey], tokens));
    }
    return toSwiftColor(resolveRef(raw[group][key].value, tokens));
  };
  return {
    surfaceCanvas: get('surface', 'canvas'),
    surfaceCard: get('surface', 'card'),
    surfaceElevated: get('surface', 'raised'),
    surfaceSunken: get('surface', 'sunken'),
    textPrimary: get('text', 'primary'),
    textSecondary: get('text', 'secondary'),
    textMuted: get('text', 'muted'),
    textOnAccent: get('text', 'on-accent'),
    borderSubtle: get('border', 'subtle'),
    borderDefault: get('border', 'default'),
    borderStrong: get('border', 'strong'),
    accentBase: get('accent', 'default'),
    accentHover: get('accent', 'hover'),
    accentSubtle: get('accent', 'subtle'),
    statusSuccessFg: get('status', 'success-fg'),
    statusWarningFg: get('status', 'warning-fg'),
    statusDangerFg: get('status', 'danger-fg'),
    statusInfoFg: get('status', 'info-fg'),
  };
}

const lightSem = extractSemantic('light');
const darkSem = extractSemantic('dark');
const modernLightSem = extractSemantic('light', 'modern');
const modernDarkSem = extractSemantic('dark', 'modern');

const modernPreset = tokens.preset?.modern;
if (!modernPreset?.light || !modernPreset?.dark) {
  throw new Error('tokens.preset.modern (light and dark) is required for Swift token generation');
}

function parseGradientStops(stopsStr, modeMap) {
  return String(stopsStr)
    .split(',')
    .map((entry) => entry.trim())
    .map((entry) => {
      const m = entry.match(/^(#[0-9A-Fa-f]{6})\s+([\d.]+)%$/);
      if (!m) {
        throw new Error(`Invalid First Light stop entry: ${entry}`);
      }
      return {
        color: toSwiftColor(m[1]),
        location: (parseFloat(m[2]) / 100).toFixed(2),
      };
    });
}

function renderModernModeInstance(name, modeMap, isDark) {
  const c = (key) => toSwiftColor(resolveRef(modeMap[key], tokens));
  const stops = parseGradientStops(modeMap['sky-stops'], modeMap)
    .map((s) => `            Gradient.Stop(color: ${s.color}, location: ${s.location})`)
    .join(',\n');
  return `    public static let ${name} = JoyModernModeTokens(
        canvas: ${c('surface-canvas')},
        card: ${c('surface-card')},
        hover: ${c('surface-hover')},
        text: ${c('text-primary')},
        textSecondary: ${c('text-secondary')},
        muted: ${c('text-muted')},
        border: ${c('border-subtle')},
        borderControl: ${c('border-default')},
        mast: ${c('mast')},
        mastHover: ${c('mast-hover')},
        mastText: ${c('mast-text')},
        mastCtl: ${c('mast-ctl')},
        action: ${c('accent-default')},
        actionHover: ${c('accent-hover')},
        actionFg: ${c('text-on-accent')},
        actionEdge: ${c('action-edge')},
        solid: ${c('solid')},
        solidHover: ${c('solid-hover')},
        solidFg: ${c('solid-fg')},
        live: ${c('live')},
        tile: ${c('brand-tile')},
        mark: ${c('brand-mark-on-tile')},
        tileEdge: ${c('tile-edge')},
        seamA: ${c('seam-a')},
        seamB: ${c('seam-b')},
        ok: ${c('status-success-fg')},
        warn: ${c('status-warning-fg')},
        bad: ${c('status-danger-fg')},
        info: ${c('status-info-fg')},
        skyText: ${c('sky-text')},
        pill: ${c('pill')},
        pillFg: ${c('pill-fg')},
        sun: ${c('sun')},
        firstLightStops: [
${stops}
        ],
        isDark: ${isDark}
    )`;
}

function renderSemanticInstance(name, sem, isDark) {
  return `    public static let ${name} = JoyThemeTokens(
        surfaceCanvas: ${sem.surfaceCanvas},
        surfaceCard: ${sem.surfaceCard},
        surfaceElevated: ${sem.surfaceElevated},
        surfaceSunken: ${sem.surfaceSunken},
        textPrimary: ${sem.textPrimary},
        textSecondary: ${sem.textSecondary},
        textMuted: ${sem.textMuted},
        textOnAccent: ${sem.textOnAccent},
        borderSubtle: ${sem.borderSubtle},
        borderDefault: ${sem.borderDefault},
        borderStrong: ${sem.borderStrong},
        accentBase: ${sem.accentBase},
        accentHover: ${sem.accentHover},
        accentSubtle: ${sem.accentSubtle},
        statusSuccessFg: ${sem.statusSuccessFg},
        statusWarningFg: ${sem.statusWarningFg},
        statusDangerFg: ${sem.statusDangerFg},
        statusInfoFg: ${sem.statusInfoFg},
        isDark: ${isDark}
    )`;
}

const spaceLines = [];
for (const [k, v] of Object.entries(tokens.space || {})) {
  const prop = 's' + k.replace('.', '_');
  spaceLines.push(`    public static let ${prop}: CGFloat = ${parsePx(v.value)}`);
}

const radiusLines = [];
for (const [k, v] of Object.entries(tokens.radius || {})) {
  const prop = kebabToCamel(k);
  radiusLines.push(`    public static let ${prop}: CGFloat = ${parsePx(v.value)}`);
}

const fontSizeLines = [];
for (const [k, v] of Object.entries(tokens['font-size'] || {})) {
  const prop = kebabToCamel(k).replace(/^(\d)/, 'n$1');
  fontSizeLines.push(`    public static let ${prop}: CGFloat = ${parsePx(v.value)}`);
}

const darkTok = (group, key) => toSwiftColor(resolveRef(tokens.semantic.dark[group][key].value, tokens));
const ramp = (name, step) => toSwiftColor(resolveRef(tokens.color[name][step].value, tokens));
const deprecatedAlias = (name, expr, replacement) =>
  `        @available(*, deprecated, message: "No canonical token; use ${replacement}.")\n        public static let ${name} = ${expr}`;

const joyDesignPaletteAndColors = `    public enum Palette {
${['950', '900', '800', '700', '600', '500'].map(step => `        public static let navy${step} = ${ramp('navy', step)}`).join('\n')}

${['400', '500', '600'].map(step => `        public static let gold${step} = ${ramp('gold', step)}`).join('\n')}

${deprecatedAlias('bronze400', ramp('gold', '300'), 'JoyColorRamps.gold300')}
${deprecatedAlias('bronze500', ramp('gold', '400'), 'JoyColorRamps.gold400')}
${deprecatedAlias('bronze600', ramp('gold', '500'), 'JoyColorRamps.gold500')}

${deprecatedAlias('sand50', ramp('cream', '100'), 'JoyColorRamps.cream100')}
${deprecatedAlias('sand200', ramp('cream', '300'), 'JoyColorRamps.cream300')}
${deprecatedAlias('sand400', darkTok('text', 'secondary'), 'Colors.textSecondary')}
${deprecatedAlias('sand600', darkTok('text', 'muted'), 'Colors.textMuted')}

        public static let success = ${darkTok('status', 'success-fg')}
        public static let danger  = ${darkTok('status', 'danger-fg')}
        public static let warn    = ${darkTok('status', 'warning-fg')}
        public static let info    = ${darkTok('status', 'info-fg')}
    }

    public enum Colors {
        public static let background     = ${darkTok('surface', 'canvas')}
        public static let surface        = ${darkTok('surface', 'card')}
        public static let surfaceVariant = ${darkTok('surface', 'raised')}
        public static let well           = ${darkTok('surface', 'sunken')}
        public static let scrim          = ${darkTok('surface', 'sunken')}.opacity(0.72)

        public static let primary        = ${darkTok('accent', 'default')}
        public static let primaryHover   = ${darkTok('accent', 'hover')}
        public static let primaryPressed = ${darkTok('accent', 'active')}
        public static let onPrimary      = ${darkTok('text', 'on-accent')}

        public static let secondary      = ${darkTok('accent', 'active')}
        public static let secondaryHover = ${darkTok('accent', 'hover')}

        public static let textPrimary    = ${darkTok('text', 'primary')}
        public static let textSecondary  = ${darkTok('text', 'secondary')}
        public static let textMuted      = ${darkTok('text', 'muted')}
        public static let textDisabled   = ${darkTok('text', 'disabled')}

        public static let border         = ${darkTok('border', 'default')}
        public static let borderStrong   = ${darkTok('border', 'strong')}
        public static let focusRing      = ${darkTok('border', 'focus')}

        public static let success        = Palette.success
        public static let danger         = Palette.danger
        public static let warn           = Palette.warn
        public static let info           = Palette.info
    }`;

const code = `// GENERATED CODE - DO NOT MODIFY BY HAND
// Source: packages/tokens/src/tokens.json
// Generator: packages/tokens/scripts/gen-swift-tokens.mjs

import Foundation
import SwiftUI

public extension Color {
    init(joyHex: UInt32, alpha: Double = 1.0) {
        let r = Double((joyHex >> 16) & 0xFF) / 255.0
        let g = Double((joyHex >> 8) & 0xFF) / 255.0
        let b = Double(joyHex & 0xFF) / 255.0
        self.init(.sRGB, red: r, green: g, blue: b, opacity: alpha)
    }
}

/// Generated primitive color ramps from tokens.json.
public enum JoyColorRamps {
${primitiveLines.join('\n')}
}

/// Generated spacing tokens from tokens.json.
public enum JoySpaceTokens {
${spaceLines.join('\n')}
}

/// Generated corner radius tokens from tokens.json.
public enum JoyRadiusTokens {
${radiusLines.join('\n')}
}

/// Generated font-size tokens from tokens.json.
public enum JoyFontSizeTokens {
${fontSizeLines.join('\n')}
}

/// Semantic theme tokens for Light and Dark modes.
public struct JoyThemeTokens: Sendable {
    public let surfaceCanvas: Color
    public let surfaceCard: Color
    public let surfaceElevated: Color
    public let surfaceSunken: Color
    public let textPrimary: Color
    public let textSecondary: Color
    public let textMuted: Color
    public let textOnAccent: Color
    public let borderSubtle: Color
    public let borderDefault: Color
    public let borderStrong: Color
    public let accentBase: Color
    public let accentHover: Color
    public let accentSubtle: Color
    public let statusSuccessFg: Color
    public let statusWarningFg: Color
    public let statusDangerFg: Color
    public let statusInfoFg: Color
    public let isDark: Bool

${renderSemanticInstance('light', lightSem, false)}

${renderSemanticInstance('dark', darkSem, true)}

${renderSemanticInstance('modernLight', modernLightSem, false)}

${renderSemanticInstance('modernDark', modernDarkSem, true)}

    public static func modern(isDark: Bool = false) -> JoyThemeTokens {
        isDark ? modernDark : modernLight
    }
}

/// Complete I-108 Modern theme mode tokens (Midnight Brass, First Light, Kintsugi seams).
public struct JoyModernModeTokens: Sendable {
    public let canvas: Color
    public let card: Color
    public let hover: Color
    public let text: Color
    public let textSecondary: Color
    public let muted: Color
    public let border: Color
    public let borderControl: Color
    public let mast: Color
    public let mastHover: Color
    public let mastText: Color
    public let mastCtl: Color
    public let action: Color
    public let actionHover: Color
    public let actionFg: Color
    public let actionEdge: Color
    public let solid: Color
    public let solidHover: Color
    public let solidFg: Color
    public let live: Color
    public let tile: Color
    public let mark: Color
    public let tileEdge: Color
    public let seamA: Color
    public let seamB: Color
    public let ok: Color
    public let warn: Color
    public let bad: Color
    public let info: Color
    public let skyText: Color
    public let pill: Color
    public let pillFg: Color
    public let sun: Color
    public let firstLightStops: [Gradient.Stop]
    public let isDark: Bool
}

/// Generated I-108 Modern theme preset tokens from tokens.json.
public enum JoyModernTokens {
    public static let radiusControl: CGFloat = ${parsePx(modernPreset.light['radius-control'])}
    public static let radiusCard: CGFloat = ${parsePx(modernPreset.light['radius-card'])}
    public static let seamWidth: CGFloat = ${parsePx(modernPreset.light['seam-width'])}
    public static let firstLightAngleDegrees: Double = ${parseFloat(modernPreset.light['sky-angle'])}

    public static let sky1 = ${toSwiftColor(modernPreset.light['sky-1'])}
    public static let sky2 = ${toSwiftColor(modernPreset.light['sky-2'])}
    public static let sky3 = ${toSwiftColor(modernPreset.light['sky-3'])}
    public static let sky4 = ${toSwiftColor(modernPreset.light['sky-4'])}
    public static let sky5 = ${toSwiftColor(modernPreset.light['sky-5'])}
    public static let sky6 = ${toSwiftColor(modernPreset.light['sky-6'])}
    public static let skyText = ${toSwiftColor(modernPreset.light['sky-text'])}
    public static let pill = ${toSwiftColor(modernPreset.light['pill'])}
    public static let pillFg = ${toSwiftColor(modernPreset.light['pill-fg'])}
    public static let sun = ${toSwiftColor(modernPreset.light['sun'])}

${renderModernModeInstance('light', modernPreset.light, false)}

${renderModernModeInstance('dark', modernPreset.dark, true)}

    public static func mode(isDark: Bool = false) -> JoyModernModeTokens {
        isDark ? dark : light
    }
}

/// Canonical JoyDesign namespace shared across macOS & iOS SwiftUI tools.
public enum JoyDesign {
${joyDesignPaletteAndColors}

    public enum Space {
        public static let s1: CGFloat = 4
        public static let s2: CGFloat = 8
        public static let s3: CGFloat = 12
        public static let s4: CGFloat = 16
        public static let s5: CGFloat = 24
        public static let s6: CGFloat = 32
    }

    public enum Radius {
        public static let r1: CGFloat = 6
        public static let r2: CGFloat = 10
        public static let r3: CGFloat = 16
    }

    public enum Typography {
        public static let display  = Font.system(size: 32, weight: .heavy, design: .rounded)
        public static let h1       = Font.system(size: 22, weight: .bold, design: .rounded)
        public static let h2       = Font.system(size: 16, weight: .bold, design: .rounded)
        public static let body     = Font.system(size: 14, weight: .regular, design: .default)
        public static let caption  = Font.system(size: 12, weight: .medium, design: .default)
        public static let value    = Font.system(size: 15, weight: .semibold, design: .monospaced)
        public static let mono     = Font.system(size: 12, weight: .regular, design: .monospaced)
        public static let monoBold = Font.system(size: 12, weight: .bold, design: .monospaced)
    }
}
`;

if (isCheck) {
  if (!fs.existsSync(targetFile)) {
    console.error(`Error: ${targetFile} does not exist. Run "node packages/tokens/scripts/gen-swift-tokens.mjs"`);
    process.exit(1);
  }
  const existing = fs.readFileSync(targetFile, 'utf8');
  if (existing !== code) {
    console.error(`Error: ${targetFile} is out of date. Run "node packages/tokens/scripts/gen-swift-tokens.mjs"`);
    process.exit(1);
  }
  console.log('Swift tokens are up to date.');
  process.exit(0);
} else {
  const dir = path.dirname(targetFile);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(targetFile, code, 'utf8');
  console.log(`Generated ${targetFile} successfully.`);
}
