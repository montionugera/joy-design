import type { YojiMood } from "./yoji-rig.js";

export type Yoji3DClipName = "idle_loop" | "thinking_loop" | "cheer_oneshot" | "try_again_oneshot";

export interface Yoji3DClip {
  readonly name: Yoji3DClipName;
  readonly loop: boolean;
  readonly startFrame: number;
  readonly endFrame: number;
  readonly startSec: number;
  readonly endSec: number;
}

export interface Yoji3DClips {
  readonly fps: number;
  readonly totalFrames: number;
  readonly crossfadeSec: readonly [number, number];
  readonly clips: readonly Yoji3DClip[];
}

export const YOJI_3D_CLIPS: Yoji3DClips;

/** Clip that plays for each YojiRig mood. */
export const YOJI_3D_MOOD_CLIP: Readonly<Record<YojiMood, Yoji3DClipName>>;

/** Absolute URL of assets-3d/YojiFluffy.glb. */
export const YOJI_3D_MODEL_URL: string;

/** True when the picture should be used instead of the 3D model: reduced motion, unknown size, or size <= 44. */
export function shouldUseYoji3DFallback(options: { size: number; reduceMotion?: boolean }): boolean;
