import test from 'node:test';
import assert from 'node:assert';
import crypto from 'node:crypto';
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

const MOUTHLESS_YOJI_2D_SHA256 = {
  'yoji-cheer.webp': 'c6bcb0f8b6c893584e5c14f6cccf5e27771336a10d2aa74dee906a97eaaedb87',
  'yoji-cheer@2x.webp': '0001c488507c9ef4b280c47115f9025774bed95a8c4c97ef4c2f7cc36cd22bc5',
  'yoji-idle.webp': '17f89dc91bd4a0c21a91e4a7752042ef8b580941ee08fc1bbc8c22213068078b',
  'yoji-idle@2x.webp': '44e75ab3a484d731e2c32bf547108ac362b6f437a35540e1d37469f307dde701',
  'yoji-sleepy.webp': 'f20aca58b3c05ae1384f17d9d873b76bbd717d71110aac4a8f151147f4543409',
  'yoji-sleepy@2x.webp': 'c485956ed68d4a91588a0c5127cdf8ecbeb4fe39891e7e97b17d3d055f4c702f',
  'yoji-thinking.webp': '9edd7c6174a995c883da3202ebd7fec268b2d89c42b2d4e550cb565dca3c9322',
  'yoji-thinking@2x.webp': 'a2bd2fec4ee2c9e4aaa36a52ff60a7178179287bc8d2291e7daee969dbc2cd5d',
  'yoji-try-again.webp': 'd3ad96ff6a132b802e3988da322df39491ccc8e7ccbb67d0dd22b7fd078d4a92',
  'yoji-try-again@2x.webp': 'ebf49f07856bd15d21f52b3b4317d92d2ee9d67fd5a2f665a30a1ebce6bc0186',
};

test('10 mouthless 2D Yoji WebPs match the Umi-verified SHA-256 digests (F-130)', () => {
  for (const [name, expected] of Object.entries(MOUTHLESS_YOJI_2D_SHA256)) {
    const digest = crypto.createHash('sha256').update(fs.readFileSync(path.join(assets, name))).digest('hex');
    assert.strictEqual(digest, expected, `${name} SHA-256 mismatch`);
  }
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
