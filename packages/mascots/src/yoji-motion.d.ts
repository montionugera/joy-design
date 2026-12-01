export interface YojiMotionState {
  blink: boolean;
  x: number;
  y: number;
  hop: boolean;
}

export interface YojiMotion {
  start(): void;
  stop(): void;
  pointAt(dx: number, dy: number): void;
  hop(): void;
  readonly state: YojiMotionState;
}

export const BLINK_MIN_MS: 3200;
export const BLINK_MAX_MS: 5800;
export const BLINK_MS: 140;
export const DOUBLE_BLINK_CHANCE: 0.2;
export const DOUBLE_BLINK_GAP_MS: 180;
export const SACCADE_MIN_MS: 4000;
export const SACCADE_MAX_MS: 6000;
export const GAZE_MAX: 3.5;
export const GLANCE_MIN_DEG: 15;
export const GLANCE_MAX_DEG: 20;
export const GLANCE_HOLD_MS: 1200;
export const HOP_MS: 320;
export const MORPH_MS: 180;
export const BREATHE_MS: 3400;

export function nextBlinkDelay(rng?: () => number): number;
export function isDoubleBlink(rng?: () => number): boolean;
export function nextSaccadeDelay(rng?: () => number): number;
export function clampGaze(x: number, y: number): { x: number; y: number };
export function saccadeTarget(rng?: () => number): { x: number; y: number };
export function gazeToward(
  dx: number,
  dy: number,
  reach?: number,
): { x: number; y: number };
export function thinkingGlance(
  side: "up-right" | "up-left",
  rng?: () => number,
): { side: "up-right" | "up-left"; x: number; y: number };
export function prefersReducedMotion(win?: {
  matchMedia?: (q: string) => { matches: boolean };
}): boolean;
export function createYojiMotion(options?: {
  mood?: string;
  reducedMotion?: boolean;
  rng?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
  onChange?: (state: YojiMotionState) => void;
}): YojiMotion;
