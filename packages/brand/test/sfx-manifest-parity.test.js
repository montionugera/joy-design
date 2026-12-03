import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(__dirname, '../../..');
const assetsDir = path.join(pkgRoot, 'assets', 'sfx');
const manifestPath = path.join(pkgRoot, 'src', 'sfx', 'manifest.json');

function resolvePlayJoymifyDir() {
  if (process.env.PLAY_JOYMIFY_DIR) return process.env.PLAY_JOYMIFY_DIR;
  const primary = path.resolve(repoRoot, '../../../play-joymify');
  if (fs.existsSync(primary)) return primary;
  for (const candidate of [
    path.resolve(repoRoot, '../../../../play-joymify'),
    path.resolve(repoRoot, '../play-joymify'),
  ]) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return primary;
}

const playJoymifyDir = resolvePlayJoymifyDir();
const sourceDir = path.join(playJoymifyDir, 'web/public/audio/sfx');

test('SFX assets and manifest parity', async (t) => {
  await t.test('assets directory contains exactly 56 mp3 files', () => {
    const files = fs.readdirSync(assetsDir).filter((f) => f.endsWith('.mp3'));
    assert.equal(files.length, 56, `Expected 56 mp3 files, found ${files.length}`);
  });

  await t.test('manifest.json exists and has 56 valid entries', () => {
    assert.ok(fs.existsSync(manifestPath), 'manifest.json must exist');
    const raw = fs.readFileSync(manifestPath, 'utf8');
    const manifest = JSON.parse(raw);
    assert.ok(Array.isArray(manifest), 'manifest.json must be an array');
    assert.equal(manifest.length, 56, `Expected 56 entries in manifest, found ${manifest.length}`);

    const allowedSources = new Set(['Pixabay', 'Mixkit', 'ElevenLabs', 'Original']);
    const names = new Set();
    const files = new Set();

    for (const entry of manifest) {
      assert.ok(typeof entry.name === 'string' && entry.name.length > 0, `Invalid name: ${entry.name}`);
      assert.ok(typeof entry.file === 'string' && entry.file.endsWith('.mp3'), `Invalid file: ${entry.file}`);
      assert.ok(typeof entry.durationMs === 'number' && entry.durationMs > 0, `durationMs must be > 0: ${entry.name}`);
      assert.ok(allowedSources.has(entry.source), `Unknown source: ${entry.source}`);
      assert.ok(typeof entry.licence === 'string' && entry.licence.length > 0, `Missing licence: ${entry.name}`);
      assert.ok(typeof entry.title === 'string' && entry.title.length > 0, `Missing title: ${entry.name}`);

      assert.ok(!names.has(entry.name), `Duplicate name: ${entry.name}`);
      assert.ok(!files.has(entry.file), `Duplicate file: ${entry.file}`);
      names.add(entry.name);
      files.add(entry.file);

      const filePath = path.join(assetsDir, entry.file);
      assert.ok(fs.existsSync(filePath), `Asset file missing from disk: ${entry.file}`);
    }
  });

  await t.test('F-110: the 5 warm acoustic UI cues are Original, short and small', () => {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const limits = { tap: [45, 75, 8], card_select: [85, 130, 12], card_flip: [140, 210, 15], wrong: [180, 260, 18], milestone: [550, 850, 35] };
    for (const [name, [min, max, kb]] of Object.entries(limits)) {
      const entry = manifest.find((e) => e.name === name);
      assert.ok(entry, `${name} is in the manifest`);
      assert.equal(entry.source, 'Original', name);
      assert.ok(entry.durationMs >= min && entry.durationMs <= max, `${name}: ${entry.durationMs} ms outside ${min}-${max}`);
      assert.ok(fs.statSync(path.join(assetsDir, entry.file)).size <= kb * 1024, `${name} over ${kb} KB`);
    }
  });

  await t.test('the 51 game cues match play-joymify source sha256 checksums', (sub) => {
    if (!fs.existsSync(sourceDir)) {
      sub.skip(`Source dir ${sourceDir} not found`);
      return;
    }
    // Brand-native Original UI cues (F-110) are not game cues and have no play-joymify copy.
    const original = new Set(JSON.parse(fs.readFileSync(manifestPath, 'utf8')).filter((e) => e.source === 'Original').map((e) => e.file));
    const files = fs.readdirSync(assetsDir).filter((f) => f.endsWith('.mp3') && !original.has(f));
    assert.equal(files.length, 51);
    for (const file of files) {
      const srcFile = path.join(sourceDir, file);
      assert.ok(fs.existsSync(srcFile), `play-joymify source missing ${file}`);
      const hash1 = crypto.createHash('sha256').update(fs.readFileSync(srcFile)).digest('hex');
      const hash2 = crypto.createHash('sha256').update(fs.readFileSync(path.join(assetsDir, file))).digest('hex');
      assert.equal(hash1, hash2, `Hash mismatch for ${file}`);
    }
  });
});
