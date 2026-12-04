import type { Component } from 'svelte';
import type { MascotId, MascotPose, MascotProps } from './data.js';

export const Mascot: Component<MascotProps>;
export { MASCOTS, POSES } from './data.js';
export type { MascotId, MascotPose, MascotInfo, MascotProps } from './data.js';
export function assetUrl(id: MascotId, pose: MascotPose, density?: 1 | 2): string;
import type { YojiRigProps } from './yoji-rig.js';
export const YojiRig: Component<YojiRigProps>;
export { SHAPES, COLORS, MOODS, EYE_PRESETS, MOOD_EYES, FINISHES, SETS, PALETTES, setYojiDefaults, getYojiDefaults } from './yoji-rig.js';
export type { YojiRigProps, YojiShape, YojiFinish, YojiColor, YojiMood, EyePreset, YojiSet, YojiPalette, YojiColorInput, YojiEyeTone } from './yoji-rig.js';
