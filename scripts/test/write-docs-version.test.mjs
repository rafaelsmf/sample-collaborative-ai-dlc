import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const script = join(root, 'scripts/write-docs-version.mjs');

const run = (manifest, { siteExists = true } = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'aidlc-docs-version-'));
  const site = join(dir, 'site');
  if (siteExists) mkdirSync(site);
  const packagePath = join(dir, 'package.json');
  writeFileSync(packagePath, typeof manifest === 'string' ? manifest : JSON.stringify(manifest));
  const result = spawnSync(process.execPath, [script, site, packagePath], { encoding: 'utf8' });
  return { ...result, target: join(site, 'version.json') };
};

test('writes the root package version for the site', () => {
  const { status, target } = run({ name: 'x', version: '2.4.1' });
  assert.equal(status, 0);
  assert.deepEqual(JSON.parse(readFileSync(target, 'utf8')), { version: '2.4.1' });
});

test('accepts a pre-release version', () => {
  const { status, target } = run({ version: '2.5.0-preview0' });
  assert.equal(status, 0);
  assert.equal(JSON.parse(readFileSync(target, 'utf8')).version, '2.5.0-preview0');
});

for (const [name, manifest] of [
  ['no version', { name: 'x' }],
  ['a numeric version', { version: 2.4 }],
  ['a null version', { version: null }],
  ['a version with a v prefix', { version: 'v2.4.1' }],
  ['a version with build metadata', { version: '2.4.1+abc' }],
  ['a version that is not SemVer', { version: 'latest' }],
  ['a manifest that is not JSON', '{ not json'],
]) {
  test(`fails and writes nothing for ${name}`, () => {
    const { status, stderr, target } = run(manifest);
    assert.notEqual(status, 0);
    assert.match(stderr, /write-docs-version|SyntaxError|JSON/);
    assert.equal(existsSync(target), false);
  });
}

test('fails when the site directory does not exist', () => {
  const { status, stderr } = run({ version: '2.4.1' }, { siteExists: false });
  assert.notEqual(status, 0);
  assert.match(stderr, /write-docs-version/);
});

test('fails without a site directory argument', () => {
  const { status, stderr } = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  assert.notEqual(status, 0);
  assert.match(stderr, /usage/);
});

test('reads the real root package.json by default', () => {
  const dir = mkdtempSync(join(tmpdir(), 'aidlc-docs-version-'));
  const { status } = spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  assert.equal(status, 0);
  assert.equal(JSON.parse(readFileSync(join(dir, 'version.json'), 'utf8')).version, version);
});
