// Heavy work must not run on GitHub-hosted computers: every job uses our own runner unless it is allowlisted as light.
// Reading the workflow as text is the behaviour under test (same style as ci-speed.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.github/workflows');
const OWN = `\${{ fromJSON(vars.CI_RUNNER || '["self-hosted","linux"]') }}`;
const LIGHT = ['ci.yml:deploy', 'publish.yml:publish'];
const HEAVY = ['changes', 'reuse-gate', 'resolve-docs', 'build', 'build-push-image']
  .map((job) => `ci.yml:${job}`)
  .concat('publish.yml:build');

// shortcut: line-based, expects 2-space job keys and a one-line runs-on; use a YAML parser if that stops holding.
const jobs = new Map();
for (const file of fs.readdirSync(dir).filter((f) => /\.ya?ml$/.test(f))) {
  const body = fs.readFileSync(path.join(dir, file), 'utf8').split(/^jobs:\s*$/m)[1] ?? '';
  const parts = body.split(/^ {2}([\w-]+):\s*$/m);
  for (let i = 1; i < parts.length; i += 2) {
    jobs.set(`${file}:${parts[i]}`, parts[i + 1].match(/^ {4}runs-on:[ \t]*(.*?)\s*$/m)?.[1]);
  }
}

test('every heavy job is still present and runs on our own runner', () => {
  for (const id of HEAVY) assert.equal(jobs.get(id), OWN, id);
});

test('only the allowlisted light jobs run on ubuntu-latest; every other job uses our own runner', () => {
  for (const [id, runsOn] of jobs) assert.equal(runsOn, LIGHT.includes(id) ? 'ubuntu-latest' : OWN, id);
});

test('no workflow job runs on a GitHub-hosted macOS or Windows computer', () => {
  for (const [id, runsOn] of jobs) assert.doesNotMatch(String(runsOn), /macos-|windows-/, id);
});
