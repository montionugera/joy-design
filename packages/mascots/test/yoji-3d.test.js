import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { YOJI_3D_CLIPS, YOJI_3D_MOOD_CLIP, YOJI_3D_MODEL_URL, shouldUseYoji3DFallback } from '../src/yoji-3d.js';

const dir = new URL('../assets-3d/', import.meta.url);

test('the glb exists, is a glTF binary and stays under 1.5 MB', () => {
  const glb = fs.readFileSync(new URL('YojiFluffy.glb', dir));
  assert.strictEqual(glb.subarray(0, 4).toString('latin1'), 'glTF');
  assert.ok(glb.length < 1.5 * 1024 * 1024, `size ${glb.length}`);
});

test('YOJI_3D_CLIPS matches yoji-fluffy-clips.json', () => {
  const json = JSON.parse(fs.readFileSync(new URL('yoji-fluffy-clips.json', dir), 'utf8'));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(YOJI_3D_CLIPS)), {
    fps: json.fps,
    totalFrames: json.total_frames,
    crossfadeSec: json.crossfade_sec,
    clips: json.clips.map((c) => ({
      name: c.name,
      loop: c.loop,
      startFrame: c.start_frame,
      endFrame: c.end_frame,
      startSec: c.start_sec,
      endSec: c.end_sec
    }))
  });
  assert.ok(Object.isFrozen(YOJI_3D_CLIPS) && Object.isFrozen(YOJI_3D_CLIPS.clips));
});

test('YOJI_3D_MODEL_URL resolves to the glb file', () => {
  assert.ok(fs.existsSync(fileURLToPath(YOJI_3D_MODEL_URL)));
});

test('fallback boundaries', () => {
  assert.strictEqual(shouldUseYoji3DFallback({ size: 44 }), true);
  assert.strictEqual(shouldUseYoji3DFallback({ size: 45 }), false);
  assert.strictEqual(shouldUseYoji3DFallback({ size: 200, reduceMotion: true }), true);
  assert.strictEqual(shouldUseYoji3DFallback({ size: NaN }), true);
});

test('every mood maps to a known clip', () => {
  const names = YOJI_3D_CLIPS.clips.map((c) => c.name);
  assert.deepStrictEqual(Object.keys(YOJI_3D_MOOD_CLIP).sort(), [
    'cheer',
    'focused',
    'idle',
    'sleepy',
    'thinking',
    'try-again'
  ]);
  for (const clip of Object.values(YOJI_3D_MOOD_CLIP)) assert.ok(names.includes(clip), clip);
});

test('the rig is mouthless: eyes and blush only', () => {
  const json = JSON.parse(fs.readFileSync(new URL('yoji-fluffy-clips.json', dir), 'utf8'));
  assert.ok(!json.blendshapes.some((b) => b.startsWith('mouth_')));
  assert.ok(!json.materials.includes('mat_yoji_mouth_inner'));
  assert.deepStrictEqual(json.blendshapes, ['blink_L', 'blink_R', 'eye_happy', 'eye_think', 'eye_uh_oh', 'cheek_blush']);

  const glb = fs.readFileSync(new URL('YojiFluffy.glb', dir));
  const jsonChunkLen = glb.readUInt32LE(12);
  const gltf = JSON.parse(glb.subarray(20, 20 + jsonChunkLen).toString('utf8'));
  const materials = (gltf.materials || []).map((m) => m.name || '');
  const targetNames = (gltf.meshes || []).flatMap((m) => m.extras?.targetNames || []);
  assert.ok(!materials.some((m) => /mouth/i.test(m)), `mouth material in glb: ${materials}`);
  assert.ok(!targetNames.some((t) => /mouth/i.test(t)), `mouth target in glb: ${targetNames}`);
  assert.deepStrictEqual(targetNames, json.blendshapes);
});
