export type YojiShape =
  | "honey"
  | "capsule"
  | "cloud"
  | "drop"
  | "squircle"
  | "circle"
  | "pebble"
  | "triangle"
  | "hexagon"
  | "square"
  | "diamond"
  | "pentagon"
  | "ghost"
  | "jelly"
  | "octopus"
  | "star";
export type YojiFinish = "flat" | "plush";
export type YojiColor = "honey" | "cobalt" | "violet" | "lime" | "coral";
/** Plush picture set. Velvet covers honey, capsule, cloud, drop, squircle; other shapes use fluffy. */
export type YojiSet = "fluffy" | "velvet";
export type YojiPalette = "soft" | "vivid" | "cozy";
/** Eye polarity: dark ink eyes on light faces, cream eyes on dark faces. */
export type YojiEyeTone = "ink" | "cream";
/** A named ramp or any 3- or 6-digit hex color string. */
export type YojiColorInput = YojiColor | `#${string}`;
export type YojiMood =
  "idle" | "thinking" | "cheer" | "try-again" | "sleepy" | "focused";
export type EyePreset =
  | "neutral"
  | "curious"
  | "chill"
  | "wink"
  | "happy"
  | "focused"
  | "thinking"
  | "shy"
  | "sleepy"
  | "surprised"
  | "sparkle"
  | "oops";
export type YojiAccessory = "dots" | "zz" | "sparkles";

export interface YojiRigProps {
  /** Body silhouette. Default 'honey'. */
  shape?: YojiShape;
  /** 'flat' (vector, no download) or 'plush' (tinted picture; falls back to flat if it fails to load). Default 'flat'. */
  finish?: YojiFinish;
  /** Plush picture set. Default from setYojiDefaults(), initially 'fluffy'. */
  set?: YojiSet;
  /** Plush tint palette for named colors. Default from setYojiDefaults(), initially 'soft'. */
  palette?: YojiPalette;
  /** Body color: a joy-tokens mascot ramp name or a hex color. Default 'honey'. */
  color?: YojiColorInput;
  /** Default 'idle'. Each mood picks default eyes, body pose and accessory. */
  mood?: YojiMood;
  /** Overrides the mood's eyes. */
  eyes?: EyePreset;
  /** Pixel size, clamped to 24-256. Default 64. */
  size?: number;
  /** Pointer gaze follow and a hop on tap. */
  interactive?: boolean;
  /** Shows the ThinkingDots bubble (thinking) or zZ (sleepy). Cheer sparkles show without it. */
  showBubble?: boolean;
  /** Accessible name. Empty or missing = decorative (aria-hidden). */
  label?: string;
  /** Forces decorative: aria-hidden, label ignored, and the thinking bubble is not a live region. */
  decorative?: boolean;
}

export interface YojiPlush {
  /** Key into PLUSH_URLS (plush-urls.js). */
  key: string;
  /** feFuncR/G/B tableValues, 33 entries each. */
  table: { r: string; g: string; b: string };
}

export interface YojiEye {
  readonly kind: "fill" | "line";
  readonly d: string;
}

export interface YojiRigModel {
  shape: YojiShape;
  /** A named color, or the normalised lowercase "#rrggbb". */
  color: YojiColor | `#${string}`;
  mood: YojiMood;
  eyes: EyePreset;
  finish: YojiFinish;
  set: YojiSet;
  palette: YojiPalette;
  eyeTone: YojiEyeTone;
  size: number;
  label: string;
  decorative: boolean;
  interactive: boolean;
  accessory: YojiAccessory | null;
  className: string;
  style: string;
  plush: YojiPlush | null;
  bodyPath: string;
  shinePath: string;
  faceTransform: string;
  gazeTransform: (gx: number, gy: number) => string;
  eyePaths: readonly YojiEye[];
  svgA11y: { role: "img"; "aria-label": string } | { "aria-hidden": "true" };
  bubbleA11y:
    { role: "status"; "aria-live": "polite" } | { "aria-hidden": "true" };
}

export const SHAPES: readonly YojiShape[];
export const FINISHES: readonly YojiFinish[];
export const SETS: readonly YojiSet[];
export const VELVET_SHAPES: readonly YojiShape[];
export const PALETTES: readonly YojiPalette[];
export const LUMA_MATRIX: string;
export const TINT_STOPS: Readonly<
  Record<
    YojiPalette,
    Record<YojiColor, readonly (readonly [number, number, number])[]>
  >
>;
export function hexColor(value: unknown): `#${string}` | null;
export function stopsFromHex(hex: string): [number, number, number][];
export function tintTable(stops: readonly (readonly number[])[]): {
  r: string;
  g: string;
  b: string;
};
export const EYE_CONTRAST_LUMINANCE_THRESHOLD: 0.1993;
export function relativeLuminance(rgb: readonly number[]): number;
export function eyeToneFor(rgb: readonly number[]): YojiEyeTone;
export function setYojiDefaults(next?: {
  set?: YojiSet;
  palette?: YojiPalette;
}): { set: YojiSet; palette: YojiPalette };
export function getYojiDefaults(): { set: YojiSet; palette: YojiPalette };
export const COLORS: readonly YojiColor[];
export const MOODS: readonly YojiMood[];
export const EYE_PRESETS: readonly EyePreset[];
export const MOOD_EYES: Readonly<Record<YojiMood, EyePreset>>;
export const MOOD_ACCESSORY: Readonly<Partial<Record<YojiMood, YojiAccessory>>>;
export const EYES: Readonly<Record<EyePreset, readonly YojiEye[]>>;
export const BODIES: Readonly<
  Record<
    YojiShape,
    { d: string; shine: string; face: { x: number; y: number; s: number } }
  >
>;
export const ZZ: readonly string[];
export const SPARKLES: readonly string[];
export const SIZE_MIN: 24;
export const SIZE_MAX: 256;
export const SIZE_DEFAULT: 64;
export function clampRigSize(size: unknown): number;
export function rigModel(props?: YojiRigProps): YojiRigModel;

/** Records a plush picture that failed to load (warns once per key in dev) and returns the key to render flat. */
export function plushFailed(key: string): string;
