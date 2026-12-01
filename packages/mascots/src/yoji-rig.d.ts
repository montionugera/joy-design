export type YojiShape = "honey" | "capsule" | "cloud" | "drop" | "squircle";
export type YojiFinish = "flat" | "plush";
export type YojiColor = "honey" | "cobalt" | "violet" | "lime" | "coral";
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
  /** 'plush' is accepted but renders 'flat' until the @3x plush bases ship. Default 'flat'. */
  finish?: YojiFinish;
  /** Body color, from the joy-tokens mascot ramps. Default 'honey'. */
  color?: YojiColor;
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
}

export interface YojiEye {
  readonly kind: "fill" | "line";
  readonly d: string;
}

export interface YojiRigModel {
  shape: YojiShape;
  color: YojiColor;
  mood: YojiMood;
  eyes: EyePreset;
  finish: "flat";
  size: number;
  label: string;
  interactive: boolean;
  accessory: YojiAccessory | null;
  className: string;
  bodyPath: string;
  shinePath: string;
  faceTransform: string;
  gazeTransform: (gx: number, gy: number) => string;
  eyePaths: readonly YojiEye[];
  svgA11y: { role: "img"; "aria-label": string } | { "aria-hidden": "true" };
}

export const SHAPES: readonly YojiShape[];
export const FINISHES: readonly YojiFinish[];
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
