// F-123 @montionugera/joy-mascots/3d: metadata for the Fluffy Yoji 3D rig (assets-3d/YojiFluffy.glb).
export const YOJI_3D_CLIPS = Object.freeze({
  fps: 30,
  totalFrames: 247,
  crossfadeSec: Object.freeze([0.2, 0.25]),
  clips: Object.freeze([
    Object.freeze({ name: 'idle_loop', loop: true, startFrame: 0, endFrame: 78, startSec: 0.0, endSec: 2.6 }),
    Object.freeze({
      name: 'thinking_loop',
      loop: true,
      startFrame: 80,
      endFrame: 158,
      startSec: 2.6667,
      endSec: 5.2667
    }),
    Object.freeze({
      name: 'cheer_oneshot',
      loop: false,
      startFrame: 160,
      endFrame: 202,
      startSec: 5.3333,
      endSec: 6.7333
    }),
    Object.freeze({
      name: 'try_again_oneshot',
      loop: false,
      startFrame: 204,
      endFrame: 246,
      startSec: 6.8,
      endSec: 8.2
    })
  ])
});

export const YOJI_3D_MOOD_CLIP = Object.freeze({
  idle: 'idle_loop',
  thinking: 'thinking_loop',
  cheer: 'cheer_oneshot',
  'try-again': 'try_again_oneshot',
  sleepy: 'idle_loop',
  focused: 'idle_loop'
});

export const YOJI_3D_MODEL_URL = new URL('../assets-3d/YojiFluffy.glb', import.meta.url).href;

export function shouldUseYoji3DFallback({ size, reduceMotion }) {
  return Boolean(reduceMotion) || !Number.isFinite(size) || size <= 44;
}
