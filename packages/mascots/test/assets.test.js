import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import './helpers.js';

const IDS = ['yoji', 'pico', 'luna', 'rex', 'mochi', 'zing', 'byte'];
const POSES = ['idle', 'cheer', 'thinking', 'try-again', 'sleepy'];
const assets = path.resolve('./assets');

test('70 WebP pictures: every character x pose x 1x/2x, right size, alpha kept', async () => {
  let total = 0;
  for (const id of IDS) {
    for (const pose of POSES) {
      for (const [px, suffix] of [[256, ''], [512, '@2x']]) {
        const file = path.join(assets, `${id}-${pose}${suffix}.webp`);
        assert.ok(fs.existsSync(file), `${file} exists`);
        const meta = await sharp(file).metadata();
        assert.strictEqual(meta.format, 'webp');
        assert.strictEqual(meta.width, px, `${id}-${pose}${suffix} width`);
        assert.strictEqual(meta.height, px);
        assert.strictEqual(meta.hasAlpha, true, `${id}-${pose}${suffix} keeps alpha`);
        total += fs.statSync(file).size;
      }
    }
  }
  assert.strictEqual(fs.readdirSync(assets).filter((f) => f.endsWith('.webp') && !f.startsWith('yoji-fluffy-') && !f.startsWith('yoji-velvet-')).length, 70);
  assert.ok(total < 2 * 1024 * 1024, `all pictures together are ${total} bytes, spec estimate is under 2 MB`);
});

test('assets.js maps all 70 pictures to bundler URLs (the .webp import stub in helpers.js stands in for Vite)', async () => {
  const { ASSETS } = await import('../src/assets.js');
  const keys = Object.keys(ASSETS);
  assert.strictEqual(keys.length, 70);
  for (const id of IDS) {
    for (const pose of POSES) {
      for (const suffix of ['', '@2x']) {
        const key = `${id}-${pose}${suffix}`;
        assert.strictEqual(ASSETS[key], `/assets/${key}.webp`, `${key} is a site-absolute URL of its own file, never file:`);
      }
    }
  }
});

// Source check kept on purpose: a bundler only emits a picture for a literal new URL('<file>', import.meta.url), and
// that is a property of the text; plain Node cannot observe it.
test('urls.js lists all 70 files as literal new URL(..., import.meta.url) calls', async () => {
  const source = fs.readFileSync(path.resolve('./src/urls.js'), 'utf8');
  const literals = source.match(/new URL\('\.\.\/assets\/[a-z-]+(@2x)?\.webp', import\.meta\.url\)\.href/g) ?? [];
  assert.strictEqual(literals.length, 70);
  const { URLS } = await import('../src/urls.js');
  assert.strictEqual(Object.keys(URLS).length, 70);
  for (const url of Object.values(URLS)) assert.ok(fs.existsSync(new URL(url)), `${url} exists`);
});

// F-110 plush masters: one golden picture per set x shape, tinted at runtime.
const { SHAPES, VELVET_SHAPES, BODIES } = await import('../src/yoji-rig.js');
const plushFiles = [
  ...SHAPES.map((s) => `yoji-fluffy-${s}`),
  ...VELVET_SHAPES.map((s) => `yoji-velvet-${s}`),
];

test('42 plush WebPs: 16 fluffy + 5 velvet shapes x 256/512 px, alpha kept, flat file names; assets/ stays under 4.5 MB', async () => {
  for (const name of plushFiles) {
    for (const [px, suffix] of [[256, ''], [512, '@2x']]) {
      const meta = await sharp(path.join(assets, `${name}${suffix}.webp`)).metadata();
      assert.deepStrictEqual([meta.format, meta.width, meta.height, meta.hasAlpha], ['webp', px, px, true], `${name}${suffix}`);
    }
  }
  const all = fs.readdirSync(assets);
  assert.strictEqual(all.filter((f) => /^yoji-(fluffy|velvet)-/.test(f)).length, 42);
  assert.ok(all.every((f) => /^[^/]+\.webp$/.test(f)), 'flat .webp names only');
  const total = all.reduce((sum, f) => sum + fs.statSync(path.join(assets, f)).size, 0);
  assert.ok(total <= 4.5 * 1024 * 1024, `assets/ is ${total} bytes, budget 4.5 MB`);
});

test('every plush picture is registered to its vector body: 50%-alpha silhouette IoU >= 0.97 (traced) / 0.8 (canonical)', async () => {
  for (const name of plushFiles) {
    const shape = name.split('-').pop();
    const svgMask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 100 100"><path d="${BODIES[shape].d}" fill="white"/></svg>`);
    const vector = await sharp(svgMask).extractChannel('alpha').raw().toBuffer();
    const picture = await sharp(path.join(assets, `${name}@2x.webp`)).extractChannel('alpha').resize(200, 200).raw().toBuffer();
    let both = 0;
    let either = 0;
    for (let i = 0; i < vector.length; i++) {
      const a = vector[i] >= 128;
      const b = picture[i] >= 128;
      if (a && b) both++;
      if (a || b) either++;
    }
    // The 11 new bodies were traced from these pictures; the 5 canonical bodies predate them and the art is only
    // bounding-box registered to them (honey, cloud and drop have their own plush outline).
    const floor = VELVET_SHAPES.includes(shape) ? 0.8 : 0.97;
    assert.ok(both / either >= floor, `${name}: IoU ${(both / either).toFixed(3)} < ${floor}`);
  }
});
