import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';

const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const provenance = fs.readFileSync(new URL('../PROVENANCE.md', import.meta.url), 'utf8');

test('GitHub Packages registry like the other packages, owner licence, version 0.4.3', () => {
  assert.strictEqual(pkg.name, '@montionugera/joy-mascots');
  // F-108: 0.2.0 adds YojiRig. F-110: 0.3.0 adds plush, 16 shapes and the framework-free ./rig entry. F-112: 0.3.1 adds eyeTone. F-113: 0.3.2 lifts the bubble thinking-dot contrast. F-123: 0.4.0 adds the ./3d Fluffy Yoji rig. F-126: 0.4.1 bundles the mouthless rig. F-127: 0.4.2 bundles the cute overhaul mouthless rig. F-130: 0.4.3 refreshes the 10 2D Yoji sprites to the mouthless set.
  assert.strictEqual(pkg.version, '0.4.3');
  assert.strictEqual(pkg.license, 'SEE LICENSE IN PROVENANCE.md');
  assert.strictEqual(pkg.publishConfig.registry, 'https://npm.pkg.github.com');
});

test('files ship the pictures, shared data and stylesheet; exports expose root, react, data, rig, css', () => {
  for (const f of ['assets', 'dist', 'src/data.js', 'src/data.d.ts', 'src/yoji-rig.js', 'src/yoji-rig.d.ts', 'src/yoji-motion.js', 'src/yoji-motion.d.ts', 'src/plush-urls.js', 'src/plush-urls.d.ts', 'src/rig.js', 'src/rig.d.ts', 'assets-3d', 'src/yoji-3d.js', 'src/yoji-3d.d.ts', 'src/urls.js', 'src/assets.js', 'src/assets.d.ts', 'src/mascot.css', 'src/*.svelte', 'PROVENANCE.md']) {
    assert.ok(pkg.files.includes(f), `files includes ${f}`);
  }
  assert.deepStrictEqual(Object.keys(pkg.exports).sort(), ['.', './3d', './data', './mascot.css', './react', './rig']);
  assert.deepStrictEqual(pkg.exports['./3d'], { types: './src/yoji-3d.d.ts', default: './src/yoji-3d.js' });
  assert.deepStrictEqual(pkg.exports['./rig'], { types: './src/rig.d.ts', default: './src/rig.js' });
});

test('PROVENANCE says the art is the owner\'s, all rights reserved, published publicly', () => {
  assert.match(provenance, /All rights reserved/);
  assert.match(provenance, /published publicly/i);
  assert.doesNotMatch(provenance, /private/i);
});

test('PROVENANCE names the owner, the ChatGPT redraw date and the Duolingo disclaimer', () => {
  assert.match(provenance, /owner/i);
  assert.match(provenance, /ChatGPT/);
  assert.match(provenance, /2026-11-05/);
  assert.match(provenance, /not Duolingo/i);
  assert.match(provenance, /Yoji, Pico, Luna, Rex, Mochi, Zing, Byte/);
});

test('the repo README tells React consumers to import mascot.css and that they need a bundler for the pictures', () => {
  const readme = fs.readFileSync(new URL('../../../README.md', import.meta.url), 'utf8');
  const section = readme.slice(readme.indexOf('## Mascots'), readme.indexOf('## Brand kit'));
  assert.ok(section.length > 100, 'a Mascots section exists before Brand kit');
  assert.ok(section.includes("import '@montionugera/joy-mascots/mascot.css'"));
  assert.match(section, /bundler/);
  assert.match(section, /file:/);
});
