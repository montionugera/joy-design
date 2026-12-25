// Holds the five published packages to the publish contract (spec I-077): names, versions,
// registry, repository link, licence, sideEffects, the files allowlist and that every path in
// `exports` is covered by it. Reading package.json is the behaviour under test.
import test from 'node:test';
import assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const readJson = (p) => JSON.parse(read(p));

const REGISTRY = 'https://npm.pkg.github.com';
const REPO_URL = 'git+https://github.com/montionugera/joy-design.git';

// Dependency order: this is also the order the workflow publishes in.
// F-107 + F-108: joy-tokens 0.3.1 (F-107 polish, F-108 mascot color ramps), joy-react/svelte 0.3.1 (F-107), joy-mascots 0.2.0 (F-108 YojiRig).
// F-110: joy-brand 0.4.0 (56 SFX cues), joy-mascots 0.3.0 (plush, 16 shapes, ./rig); F-112: joy-mascots 0.3.1 (eyeTone); F-113: joy-mascots 0.3.2 (bubble thinking dots --joy-text-secondary); F-123: joy-mascots 0.4.0 (./3d Fluffy Yoji rig); F-126: joy-mascots 0.4.1 (mouthless Fluffy Yoji rig); F-127: joy-mascots 0.4.2 (cute overhaul mouthless Fluffy Yoji rig); F-130: joy-mascots 0.4.3 (mouthless 2D Yoji sprites).
// F-115: joy-react/svelte 0.3.2 (WAI-ARIA 1.2 fixes: Cascader, TreeSelect, TimePicker, DateRangePicker, Tag, Upload).
// F-119: joy-tokens/react/svelte 0.3.4 (fin, border-alpha, preset.linear, picker a11y). F-118: joy-tokens 0.3.3 (genre --joy-focus-ring outline shorthand). F-116 + F-117: joy-tokens 0.3.2 (select chevron), joy-react/svelte 0.3.3 (picker a11y), joy-icons 0.3.1 (Waveform, Volume1, Music shipped unbumped in e4951cf3).
// `sources` are the package-relative paths whose commits must be released by a version bump (see the drift guard below).
const PUBLISHED = [
  { dir: 'tokens', name: '@montionugera/joy-tokens', version: '0.3.4', sources: ['build.js', 'src', 'scripts'], license: 'MIT', sideEffects: ['**/*.css'], files: ['dist'] },
  { dir: 'icons', name: '@montionugera/joy-icons', version: '0.3.1', sources: ['src'], license: 'SEE LICENSE IN PROVENANCE.md', sideEffects: false, files: ['dist', 'src/index.ts', 'src/index.d.ts', 'src/*.svelte', 'PROVENANCE.md'] },
  { dir: 'brand', name: '@montionugera/joy-brand', version: '0.4.0', sources: ['src', 'assets', 'build.js'], license: 'SEE LICENSE IN PROVENANCE.md', sideEffects: false, files: ['src', 'assets', 'PROVENANCE.md'] },
  { dir: 'react', name: '@montionugera/joy-react', version: '0.3.4', sources: ['src'], license: 'MIT', sideEffects: false, files: ['dist'] },
  { dir: 'svelte', name: '@montionugera/joy-svelte', version: '0.3.4', sources: ['src/lib'], license: 'MIT', sideEffects: false, files: ['src/lib'] },
  { dir: 'mascots', name: '@montionugera/joy-mascots', version: '0.4.3', sources: ['src', 'assets', 'assets-3d'], license: 'SEE LICENSE IN PROVENANCE.md', sideEffects: ['*.css'], files: ['assets', 'assets-3d', 'dist', 'src/index.ts', 'src/index.d.ts', 'src/data.js', 'src/data.d.ts', 'src/urls.js', 'src/assets.js', 'src/assets.d.ts', 'src/yoji-rig.js', 'src/yoji-rig.d.ts', 'src/yoji-motion.js', 'src/yoji-motion.d.ts', 'src/plush-urls.js', 'src/plush-urls.d.ts', 'src/plush-assets.js', 'src/plush-assets.d.ts', 'src/rig.js', 'src/rig.d.ts', 'src/yoji-3d.js', 'src/yoji-3d.d.ts', 'src/mascot.css', 'src/*.svelte', 'PROVENANCE.md'] },
];

/** Every string leaf of an `exports` value. */
function exportTargets(value) {
  if (typeof value === 'string') return [value];
  if (value && typeof value === 'object') return Object.values(value).flatMap(exportTargets);
  return [];
}

/** True when a package-relative path (`./dist/index.js`, `./assets/*`) is shipped by the allowlist. */
function covered(target, files) {
  const rel = target.replace(/^\.\//, '');
  return files.some((entry) => {
    if (entry.includes('*')) {
      const pattern = entry.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]+');
      return new RegExp(`^${pattern}$`).test(rel);
    }
    return rel === entry || rel.startsWith(`${entry}/`);
  });
}

for (const spec of PUBLISHED) {
  test(`${spec.name}: publish metadata matches the contract`, () => {
    const pkg = readJson(`packages/${spec.dir}/package.json`);
    assert.notStrictEqual(pkg.private, true, `${spec.name}: a published package must not be private`);
    const expected = {
      name: spec.name,
      version: spec.version,
      publishConfig: { registry: REGISTRY },
      repository: { type: 'git', url: REPO_URL, directory: `packages/${spec.dir}` },
      license: spec.license,
      sideEffects: spec.sideEffects,
      files: spec.files,
    };
    for (const [field, value] of Object.entries(expected)) {
      assert.deepStrictEqual(pkg[field], value, `${spec.name}: ${field} does not match the contract`);
    }
  });

  test(`${spec.name}: every exports, main, module and types path is inside files`, () => {
    const pkg = readJson(`packages/${spec.dir}/package.json`);
    const targets = [...exportTargets(pkg.exports), pkg.main, pkg.module, pkg.types].filter(Boolean);
    assert.ok(targets.length > 0, 'expected at least one entry point');
    for (const target of targets) {
      assert.ok(covered(target, pkg.files), `${target} is not shipped by files ${JSON.stringify(pkg.files)}`);
    }
  });
}

test('joy-react resolves to built output, not TypeScript source', () => {
  const pkg = readJson('packages/react/package.json');
  assert.strictEqual(pkg.main, './dist/index.js');
  assert.strictEqual(pkg.module, './dist/index.js');
  assert.strictEqual(pkg.types, './dist/index.d.ts');
  assert.deepStrictEqual(pkg.exports, {
    '.': { types: './dist/index.d.ts', import: './dist/index.js', default: './dist/index.js' },
  });
  assert.strictEqual(pkg.scripts.build, 'tsc -p tsconfig.build.json');
});

test('joy-icons builds only its React entry; the Svelte entry stays source', () => {
  const pkg = readJson('packages/icons/package.json');
  assert.deepStrictEqual(pkg.exports['./react'], { types: './dist/react.d.ts', default: './dist/react.js' });
  assert.deepStrictEqual(pkg.exports['.'], { types: './src/index.d.ts', svelte: './src/index.ts', default: './src/index.ts' });
  assert.strictEqual(pkg.scripts.build, 'tsc -p tsconfig.build.json');
  assert.match(read('packages/icons/src/react.ts'), /^export type \{ IconProps \} from "\.\/react\/Activity\.js";$/m);
});

test('joy-react depends only on published workspace packages', () => {
  const pkg = readJson('packages/react/package.json');
  const publishedNames = PUBLISHED.map((p) => p.name);
  const workspaceDeps = Object.entries(pkg.dependencies).filter(([, range]) => String(range).startsWith('workspace:'));
  assert.deepStrictEqual(
    workspaceDeps.map(([name]) => name).sort(),
    ['@montionugera/joy-brand', '@montionugera/joy-icons', '@montionugera/joy-tokens'],
  );
  for (const [name] of workspaceDeps) assert.ok(publishedNames.includes(name), `${name} is not a published package`);
});

test('joy-svelte ships its source: every export points into the published src/lib', () => {
  const pkg = readJson('packages/svelte/package.json');
  assert.strictEqual(pkg.name, '@montionugera/joy-svelte');
  assert.deepStrictEqual(pkg.exports['.'], { types: './src/lib/index.ts', svelte: './src/lib/index.ts', default: './src/lib/index.ts' });
  assert.ok(fs.existsSync(path.join(root, 'packages/svelte/src/lib/index.ts')), 'the export target must exist');
});

test('turbo builds dependencies before the type-check', () => {
  const turbo = readJson('turbo.json');
  assert.ok(turbo.tasks.check.dependsOn.includes('^build'), 'check must depend on ^build: joy-react reads joy-icons declarations from dist');
});

for (const [dir, peers] of [['react', ['react', 'react-dom']], ['icons', ['react']]]) {
  test(`joy-${dir} declares React 19 peer dependencies`, () => {
    const pkg = readJson(`packages/${dir}/package.json`);
    for (const peer of peers) assert.strictEqual(pkg.peerDependencies[peer], '^19.0.0', `joy-${dir}: peerDependencies.${peer}`);
  });
}

test('@montionugera/joy-tokens exports theme.css and tailwind entry points', () => {
  const pkg = readJson('packages/tokens/package.json');
  assert.strictEqual(pkg.exports['./theme.css'], './dist/theme.css');
  assert.strictEqual(pkg.exports['./tailwind'], './dist/tailwind-theme.css');
});

// ---- Version drift: a commit to a package's shipped sources must be released by a later version bump. ----
// Caught late before: joy-icons 0.3.0 gained Waveform, Volume1 and Music in e4951cf3 with no bump.
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
// Test repos: no signing or hooks from the developer's global git config.
const commitAll = (cwd, msg) => {
  git(cwd, 'add', '-A');
  git(cwd, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', msg);
};
const lines = (text) => text.split('\n').filter(Boolean);

/** Throws on a shallow clone: the guard below would see a truncated history and pass for the wrong reason. */
function assertFullHistory(cwd) {
  if (git(cwd, 'rev-parse', '--is-shallow-repository') === 'true') {
    throw new Error('the version-drift guard needs full git history, but this is a shallow clone: check out with fetch-depth: 0 (or run git fetch --unshallow)');
  }
}

/** The parsed JSON "version" of `file` at `rev`, or undefined when the file does not exist there. */
function versionAt(cwd, rev, file) {
  if (!rev || !git(cwd, 'ls-tree', '--name-only', rev, '--', file)) return undefined;
  return JSON.parse(git(cwd, 'show', `${rev}:${file}`)).version;
}

// shortcut: compares x.y.z numerically and ignores pre-release tags; upgrade if a package ever publishes one.
const semverGreater = (a, b) => {
  const [x, y] = [a, b].map((v) => v.split(/[-+]/)[0].split('.').map(Number));
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
};

/** The newest commit reachable from `ref` that raised the parsed "version" of `file`; -G only finds candidates. */
function lastVersionBump(cwd, file, ref) {
  const candidates = lines(git(cwd, 'log', '--full-history', '-G', '"version":', '--format=%H %P', ref, '--', file));
  const raised = candidates.find((line) => {
    const [sha, parent] = line.split(' ');
    const [now, before] = [versionAt(cwd, sha, file), versionAt(cwd, parent, file)];
    return now !== undefined && (before === undefined || semverGreater(now, before));
  });
  return raised?.split(' ')[0];
}

/** Fails when a commit reachable from `ref` but not from the package's last version bump touched its shipped sources. */
function assertNoVersionDrift(cwd, { dir, sources }, ref = 'HEAD') {
  assertFullHistory(cwd);
  const file = `packages/${dir}/package.json`;
  const bump = lastVersionBump(cwd, file, ref);
  assert.ok(bump, `${file}: no commit sets its "version"`);
  const paths = sources.map((s) => `packages/${dir}/${s}`);
  const unreleased = lines(git(cwd, 'log', '--full-history', '--no-merges', '--abbrev=8', '--format=%h %s', `${bump}..${ref}`, '--', ...paths));
  const version = versionAt(cwd, ref, file);
  const bumped = versionAt(cwd, bump, file);
  assert.strictEqual(version, bumped, `${file} is ${version}, but its last bump (${bump.slice(0, 8)}) set ${bumped}: a revert or merge undid it, bump the version`);
  assert.deepStrictEqual(unreleased, [], `${file} is still ${version} (set in ${bump.slice(0, 8)}), but ${paths.join(', ')} changed since: bump the version`);
}

for (const spec of PUBLISHED) {
  test(`${spec.name}: every shipped-source commit is released by a version bump`, () => assertNoVersionDrift(root, spec));
}

test('the drift guard fails closed on a shallow clone', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'joy-drift-'));
  try {
    const origin = path.join(tmp, 'origin');
    fs.mkdirSync(origin);
    git(origin, 'init', '-q');
    fs.writeFileSync(path.join(origin, 'a'), '1');
    commitAll(origin, 'one');
    fs.writeFileSync(path.join(origin, 'a'), '2');
    commitAll(origin, 'two');
    git(tmp, 'clone', '-q', '--depth', '1', `file://${origin}`, 'shallow');
    assert.throws(() => assertFullHistory(path.join(tmp, 'shallow')), /shallow clone: check out with fetch-depth: 0/);
    assert.doesNotThrow(() => assertFullHistory(origin));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('the drift guard fails on an unbumped source change and passes once the version moves', () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'joy-drift-'));
  const spec = { dir: 'icons', sources: ['src'] };
  const pkgFile = path.join(repo, 'packages/icons/package.json');
  const write = (rel, text) => {
    fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true });
    fs.writeFileSync(path.join(repo, rel), text);
  };
  const commit = (msg) => commitAll(repo, msg);
  try {
    git(repo, 'init', '-q');
    write('packages/icons/package.json', '{\n  "name": "x",\n  "version": "0.3.0"\n}\n');
    write('packages/icons/src/index.ts', 'export {};\n');
    commit('release 0.3.0');
    assert.doesNotThrow(() => assertNoVersionDrift(repo, spec));

    write('packages/icons/src/Waveform.ts', 'export const Waveform = 1;\n');
    commit('add Waveform without a bump');
    assert.throws(() => assertNoVersionDrift(repo, spec), /packages\/icons\/package\.json is still 0\.3\.0[\s\S]*add Waveform without a bump/);

    // A "version": line that changes without changing the parsed version is not a bump.
    fs.writeFileSync(pkgFile, '{\n  "name": "x",\n    "version":   "0.3.0"\n}\n');
    commit('reformat package.json');
    assert.throws(() => assertNoVersionDrift(repo, spec), /still 0\.3\.0/);

    // Paths outside the shipped sources do not count; a dependency "version" key does not count as a bump.
    write('packages/icons/README.md', 'docs\n');
    write('packages/icons/test/x.json', '{ "version": "9.9.9" }\n');
    commit('docs and tests');
    assert.throws(() => assertNoVersionDrift(repo, spec), /still 0\.3\.0/);

    fs.writeFileSync(pkgFile, '{\n  "name": "x",\n  "version": "0.3.1"\n}\n');
    commit('release 0.3.1');
    assert.doesNotThrow(() => assertNoVersionDrift(repo, spec));

    // Reverting the bump puts the published 0.3.0 back: the revert is not a release.
    git(repo, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'revert', '--no-edit', 'HEAD');
    assert.throws(() => assertNoVersionDrift(repo, spec), /is 0\.3\.0, but its last bump \([0-9a-f]+\) set 0\.3\.1/);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test('the drift guard catches the real joy-icons 0.3.0 drift at e4951cf3', () => {
  const icons = PUBLISHED.find((p) => p.dir === 'icons');
  assert.throws(() => assertNoVersionDrift(root, icons, 'e4951cf3'), /packages\/icons\/package\.json is still 0\.3\.0[\s\S]*e4951cf3/);
});

// ---- The publish workflow. It is read as text: its shape is the behaviour under test. ----
const wf = read('.github/workflows/publish.yml');
// Comment lines are dropped so that a rule cannot be satisfied, or broken, by prose.
const code = wf.split('\n').filter((line) => !/^\s*#/.test(line)).join('\n');
const [topLevel, jobsText] = code.split(/\njobs:\s*\n/);
const jobs = Object.fromEntries(jobsText.split(/^(?=  [\w-]+:\n)/m).map((block) => [block.match(/^  ([\w-]+):/)[1], block]));
const stepsOf = (job) => jobs[job].split('\n      - name:').slice(1).map((block) => ({ name: block.split('\n')[0].trim(), block }));
const permissionsOf = (text, indent) => {
  const m = text.match(new RegExp(`^${indent}permissions:\\n((?:${indent}  \\S.*\\n)+)`, 'm'));
  return m ? Object.fromEntries(m[1].trim().split('\n').map((line) => line.trim().split(/:\s*/))) : null;
};
const count = (text, re) => (text.match(re) || []).length;
const buildSteps = stepsOf('build');
const publishSteps = stepsOf('publish');
const step = (steps, pred, what) => {
  const found = steps.filter(pred);
  assert.strictEqual(found.length, 1, `expected exactly one step: ${what}`);
  return found[0];
};

test('the publish workflow triggers on a packages-v* tag or a manual run that defaults to a dry run', () => {
  assert.match(wf, /^\s+- 'packages-v\*'$/m, 'trigger must be a packages-v* tag');
  assert.match(wf, /^\s+dry_run:$/m, 'manual runs need a dry_run input');
  assert.match(wf, /dry_run:[\s\S]*?default:\s*true/, 'dry_run input must default to true');
  assert.ok(topLevel.includes("DRY_RUN: ${{ github.event_name == 'workflow_dispatch' && inputs.dry_run && 'true' || 'false' }}"), 'DRY_RUN must be true only for a manual run with the input on');
  assert.ok(!topLevel.includes('NODE_AUTH_TOKEN'), 'no top-level NODE_AUTH_TOKEN');
  assert.ok(!wf.includes('JOYMIFY_PACKAGES_TOKEN'), 'no organisation token: the packages live under the repository owner');
  assert.ok(!wf.includes('@joymify'), 'no old scope in the publish workflow');
  assert.ok(!/npmjs|id-token|trusted publish/i.test(wf), 'GitHub Packages is the only registry: no npmjs.org path, OIDC or trusted publishing');
});

test('publish permissions exist only on the publish job', () => {
  assert.deepStrictEqual(Object.keys(jobs), ['build', 'publish'], 'the workflow has exactly a build job and a publish job');
  assert.deepStrictEqual(permissionsOf(topLevel, ''), { contents: 'read' }, 'workflow-level permissions must be contents: read only');
  assert.deepStrictEqual(permissionsOf(jobs.build, '    '), { contents: 'read' }, 'the build job runs third-party code, so it gets contents: read only');
  assert.deepStrictEqual(
    permissionsOf(jobs.publish, '    '),
    { contents: 'read', packages: 'write' },
    'the publish job needs packages: write (GitHub Packages), nothing else',
  );
  assert.strictEqual(count(code, /packages: write/g), 1, 'packages: write must appear exactly once in the workflow');
  assert.ok(jobs.publish.includes('packages: write') && !jobs.build.includes('packages: write') && !topLevel.includes('packages: write'), 'packages: write belongs to the publish job only');
  assert.strictEqual(count(code, /^\s*permissions:$/gm), 3, 'permissions are declared at the top and once per job, never on a step');
  assert.ok(!/write-all|permissions:[ \t]*\S/.test(code), 'no shorthand permissions such as write-all');
});

test('both jobs run in the packages environment, and publish waits for build on real runs only', () => {
  for (const job of ['build', 'publish']) {
    assert.match(jobs[job], /^    environment: packages$/m, `the ${job} job must run in the packages environment so the repository setting can restrict it`);
  }
  assert.match(jobs.publish, /^    needs: build$/m, 'publish must wait for build');
  assert.match(jobs.publish, /^    if: github\.event_name != 'workflow_dispatch' \|\| !inputs\.dry_run$/m, 'the publish job must be skipped on a dry run');
  assert.ok(!code.includes('continue-on-error'), 'no step may hide a failure');
});

test('the built-in token and NODE_AUTH_TOKEN are used only where intended', () => {
  // Both spellings name the same token.
  assert.strictEqual(count(code, /secrets\.GITHUB_TOKEN/g), 2, 'secrets.GITHUB_TOKEN is used only in the GitHub Packages publish and verify steps');
  assert.strictEqual(count(code, /github\.token/g), 1, 'github.token is used only by the gate');
  assert.strictEqual(count(code, /\bsecrets\./g), 3, 'the only stored secret is CLI_DOCS_READ_TOKEN');
  assert.strictEqual(count(jobs.build, /secrets\.GITHUB_TOKEN/g), 0, 'the build job must not use secrets.GITHUB_TOKEN');
  assert.strictEqual(count(jobs.publish, /github\.token/g), 0, 'the publish job must not use github.token');

  const gate = step(buildSteps, (s) => s.block.includes('scripts/integration.sh'), 'gate');
  assert.ok(gate.block.includes('GH_TOKEN: ${{ github.token }}'), 'the gate downloads the portal docs with the read-only token');
  assert.ok(gate.block.includes('CLI_DOCS_READ_TOKEN: ${{ secrets.CLI_DOCS_READ_TOKEN }}'), 'the gate reads the private cli docs');
  assert.strictEqual(count(code, /secrets\.CLI_DOCS_READ_TOKEN/g), 1, 'no other step gets the docs token');
  const githubPublish = step(publishSteps, (s) => s.name.startsWith('Publish to GitHub Packages'), 'GitHub Packages publish');
  const verify = step(publishSteps, (s) => s.name.startsWith('Verify'), 'verify');
  for (const s of [githubPublish, verify]) {
    assert.ok(s.block.includes('NODE_AUTH_TOKEN: ${{ secrets.GITHUB_TOKEN }}'), `${s.name}: must authenticate with the built-in token`);
  }
  const dryRun = step(buildSteps, (s) => s.name.startsWith('Dry run'), 'dry run');
  assert.ok(dryRun.block.includes('NODE_AUTH_TOKEN: dry-run-no-auth'), 'a dry run must never receive the real publish token');
  assert.strictEqual(count(jobs.build, /NODE_AUTH_TOKEN/g), 1, 'the build job sets NODE_AUTH_TOKEN only to the dry-run placeholder');
  assert.strictEqual(count(jobs.publish, /NODE_AUTH_TOKEN/g), 2, 'the publish job sets NODE_AUTH_TOKEN only on the GitHub Packages publish and verify steps');
});

test('the build job checks out without credentials, gates, builds, tests and packs', () => {
  const checkout = step(buildSteps, (s) => s.block.includes('actions/checkout@'), 'checkout');
  assert.ok(checkout.block.includes('persist-credentials: false'), 'checkout must not leave credentials in the git config');
  assert.ok(checkout.block.includes('fetch-depth: 0'), 'checkout must fetch history so origin/main is present');
  assert.strictEqual(buildSteps[0], checkout, 'checkout is the first step');
  assert.ok(!code.includes('git fetch'), 'the workflow must not run git fetch: checkout dropped its credentials, and origin/main must stay as checked out');
  const onMain = step(buildSteps, (s) => s.block.includes('git merge-base --is-ancestor "$GITHUB_SHA" origin/main'), 'on-main check');
  assert.ok(onMain.block.includes("if: env.DRY_RUN == 'false'"), 'a real publish must refuse a commit that is not on main');
  for (const needle of ["flutter-version: '3.32.8'", 'playwright install --with-deps chromium', 'apt-get install -y -qq ripgrep', 'pnpm install --frozen-lockfile']) {
    assert.ok(jobs.build.includes(needle), `runner setup must include: ${needle}`);
  }
  assert.match(jobs.build, /scope: '@montionugera'/, 'setup-node must target the @montionugera scope');
  assert.match(jobs.build, /registry-url: 'https:\/\/npm\.pkg\.github\.com'/, 'setup-node must target GitHub Packages');

  const gate = step(buildSteps, (s) => s.block.includes('scripts/integration.sh'), 'gate');
  const smoke = step(buildSteps, (s) => s.block.includes('scripts/test/consumer-smoke.sh'), 'tarball test');
  const pack = step(buildSteps, (s) => s.name.startsWith('Pack'), 'pack');
  const upload = step(buildSteps, (s) => s.block.includes('actions/upload-artifact@'), 'upload');
  for (const s of [gate, smoke, pack, upload]) {
    assert.ok(!s.block.includes('if:'), `${s.name}: must have no if:`);
  }
  const tagStep = step(buildSteps, (s) => s.name === 'Check the tag matches the package versions', 'tag check');
  assert.ok(tagStep.block.includes("if: github.ref_type == 'tag'"), "tag check step must have if: github.ref_type == 'tag'");
  const dryRun = step(buildSteps, (s) => s.name.startsWith('Dry run'), 'dry run');
  assert.ok(dryRun.block.includes("if: env.DRY_RUN == 'true'"), "Dry run step must have if: env.DRY_RUN == 'true'");
  assert.strictEqual(count(dryRun.block, /npm publish "\$tgz" --registry "\$REGISTRY_URL" "--@montionugera:registry=\$REGISTRY_URL" --dry-run$/gm), 1, 'the dry run runs npm publish --dry-run against GitHub Packages, scope pinned');
  assert.strictEqual(count(jobs.build, /npm publish/g), 1, 'the build job never publishes: its only npm publish call is the dry run');
  assert.ok(dryRun.block.includes('tgz="$packs/github/montionugera-joy-$dir-$version.tgz"') && dryRun.block.includes('[ ! -f "$tgz" ]'), 'the dry run checks the same fixed tarball path and version shape a real run publishes');

  // Pack: one GitHub Packages set from pnpm pack, package.json untouched, each tarball's registry checked.
  assert.strictEqual(count(pack.block, /pnpm pack --pack-destination "\$out\/github"/g), 1, 'the tarballs must come from pnpm pack (it resolves workspace:*)');
  assert.ok(!pack.block.includes('publishConfig=') && !pack.block.includes('trap '), 'packing must not rewrite any package.json');
  assert.ok(pack.block.indexOf('git status --porcelain') > pack.block.indexOf('pnpm pack'), 'packing must end by checking the tree is clean');
  assert.ok(pack.block.includes('manifest.json') && pack.block.includes('.publishConfig.registry') && pack.block.includes('if [ "$got" != "$REGISTRY_URL" ]; then'), 'the pack step writes the manifest and checks each tarball names GitHub Packages');
  assert.ok(upload.block.includes('name: publish-tarballs') && upload.block.includes('if-no-files-found: error'), 'the tarballs and manifest are uploaded as the publish-tarballs artifact');
  assert.ok(!jobs.build.includes('packages/brand && node build.js') && !jobs.build.includes('joy-brand build'), 'the workflow must not run the brand build itself');

  const order = [
    'run: ./scripts/integration.sh',
    'pnpm --filter @montionugera/joy-icons build',
    'pnpm --filter @montionugera/joy-react build',
    'run: ./scripts/test/consumer-smoke.sh',
    'git status --porcelain',
    'name: Check the tag matches the package versions',
    'pnpm pack --pack-destination "$out/github"',
    'name: Dry run',
    'actions/upload-artifact@',
  ];
  const positions = order.map((needle) => jobs.build.indexOf(needle));
  for (const [i, pos] of positions.entries()) assert.ok(pos >= 0, `build job must contain: ${order[i]}`);
  assert.deepStrictEqual(positions, [...positions].sort((a, b) => a - b), 'build steps must run in gate, build, tarball-test, clean-tree, tag-check, pack, dry-run, upload order');
});

test('the publish job runs no repository code: it only downloads the tarballs and uploads them', () => {
  const uses = [...jobs.publish.matchAll(/uses:\s*(\S+)@/g)].map((m) => m[1]);
  assert.deepStrictEqual(uses, ['actions/download-artifact', 'actions/setup-node'], 'the publish job may use only download-artifact and setup-node');
  for (const [needle, why] of [
    ['actions/checkout', 'no checkout of the repository'],
    ['pnpm', 'no pnpm: no install, no build, no pack'],
    ['scripts/', 'no repository script'],
    ['git ', 'no git command'],
    ['npx', 'no npx'],
    ['node_modules', 'nothing from node_modules'],
    ['packages/', 'no path into the source tree'],
  ]) {
    assert.ok(!jobs.publish.includes(needle), `publish job: ${why} (found "${needle}")`);
  }
  assert.strictEqual(count(jobs.publish, /npm install/g), 0, 'the publish job installs nothing');
  assert.strictEqual(publishSteps[0].block.includes('actions/download-artifact@'), true, 'the first step downloads the tarballs');
  assert.ok(publishSteps[0].block.includes('name: publish-tarballs'), 'publish must download the artifact that build uploaded');
  for (const s of publishSteps.filter((x) => x.block.includes('\n        run:'))) {
    assert.ok(s.block.includes("if: env.DRY_RUN == 'false'"), `${s.name}: every publish-job script must be a real-run step`);
  }
});

test('the publish job publishes to GitHub Packages, then verifies, in dependency order', () => {
  const githubPublish = step(publishSteps, (s) => s.name.startsWith('Publish to GitHub Packages'), 'GitHub Packages publish');
  const verify = step(publishSteps, (s) => s.name.startsWith('Verify'), 'verify');
  const setups = publishSteps.filter((s) => s.block.includes('actions/setup-node@'));
  assert.strictEqual(setups.length, 1, 'one setup-node, for GitHub Packages');
  assert.ok(setups[0].block.includes("registry-url: 'https://npm.pkg.github.com'") && setups[0].block.includes("scope: '@montionugera'"), 'setup-node must target GitHub Packages and the @montionugera scope');

  assert.deepStrictEqual(
    publishSteps.map((s) => s.name),
    [publishSteps[0].name, setups[0].name, githubPublish.name, verify.name, publishSteps.at(-1).name],
    'publish steps must run in download, setup, GitHub Packages publish, verify, final-check order',
  );

  // npm publish uploads only a tarball that pnpm pack made in the build job.
  assert.ok(!code.includes('pnpm publish'), 'pnpm publish is not used: it would need the source tree in the privileged job');
  assert.ok(!/\bnpm publish\b/.test(code.replace(/npm publish "\$tgz"/g, '')), 'npm publish may only upload a pnpm-packed tarball ("$tgz"), never a package directory');
  assert.ok(!jobs.publish.includes('--dry-run'), 'the publish job has no dry-run branch: it is skipped on a dry run');

  assert.ok(githubPublish.block.includes('npm view "$name@$version" version --registry "$REGISTRY_URL"'), 'must ask GitHub Packages before publishing each package');
  assert.ok(githubPublish.block.includes("grep -q 'E404'"), 'only a 404 means "not published yet"; any other lookup failure stops the run');
  assert.ok(githubPublish.block.includes('SCOPE_PIN="--@montionugera:registry=$REGISTRY_URL"'), 'the scope must be pinned to GitHub Packages');
  assert.strictEqual(count(githubPublish.block, /npm publish "\$tgz" --ignore-scripts --registry "\$REGISTRY_URL" "\$SCOPE_PIN"$/gm), 1, 'GitHub Packages publish uploads the github-set tarball and runs no lifecycle script');
  assert.strictEqual(count(jobs.publish, /npm publish/g), 1, 'one npm publish call in the publish job');
  // The privileged job builds each tarball path from fixed parts, never from a path in the artifact.
  assert.ok(githubPublish.block.includes('tgz="$packs/github/montionugera-joy-$dir-$version.tgz"'), 'the GitHub Packages tarball path is fixed');
  assert.ok(!/manifest\.json'\)\.\$dir\.github/.test(jobs.publish), 'the publish job must not take a tarball path from the manifest');
  assert.strictEqual(count(jobs.publish, /\[ ! -f "\$tgz" \]/g), 1, 'the publish refuses a tarball path that is not a regular file');
  assert.ok(topLevel.includes('REGISTRY_URL: https://npm.pkg.github.com'), 'REGISTRY_URL is GitHub Packages');
  assert.ok(verify.block.includes('npm view "$name@$version" version --registry "$REGISTRY_URL"') && verify.block.includes('exit 1'), 'verify must fail when a version is not on GitHub Packages');

  // Dependency order, and the fixed names: nothing is taken from the artifact but versions and files.
  const loops = code.match(/for dir in ([a-z ]+); do/g) || [];
  assert.strictEqual(loops.length, 5, 'pack, registry check, dry run, publish and verify each loop over the packages');
  for (const loop of loops) assert.strictEqual(loop, 'for dir in tokens icons brand react svelte mascots; do', 'packages must be handled in dependency order');
  for (const s of [githubPublish, verify]) {
    assert.ok(s.block.includes('name="@montionugera/joy-$dir"'), `${s.name}: the loop must use the fixed @montionugera/joy-* names`);
  }
});

test('a run fails as "nothing to publish" only in the final step', () => {
  const githubPublish = step(publishSteps, (s) => s.name.startsWith('Publish to GitHub Packages'), 'GitHub Packages publish');
  const last = publishSteps.at(-1);
  assert.strictEqual(last.name, 'Fail when nothing was published');
  assert.strictEqual(count(code, /nothing to publish/g), 1, 'only the final step may fail the run for having nothing to publish');
  assert.ok(last.block.includes('nothing to publish') && last.block.includes('exit 1'), 'the final step fails the run');
  assert.ok(!/published" -eq 0/.test(githubPublish.block), 'the publish step must not fail for publishing nothing');
  assert.match(githubPublish.block, /^        id: github$/m);
  assert.ok(githubPublish.block.includes('echo "published=$published" >> "$GITHUB_OUTPUT"'), 'the publish step must report how many versions it published');
  assert.ok(last.block.includes('GITHUB_PUBLISHED: ${{ steps.github.outputs.published }}') && last.block.includes('if [ "${GITHUB_PUBLISHED:-0}" -eq 0 ]; then'), 'the final step fails only when nothing was published');
  assert.ok(last.block.includes("if: env.DRY_RUN == 'false'") && !last.block.includes('always()'), 'the final step is a real-run step and does not mask an earlier failure');
  assert.ok(last.block.indexOf('if [ "$GITHUB_RUN_ATTEMPT" -gt 1 ]; then') < last.block.indexOf('nothing to publish'), 'only a re-run may accept that every version is already published');
});
