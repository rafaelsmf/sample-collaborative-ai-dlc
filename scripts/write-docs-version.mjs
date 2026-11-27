#!/usr/bin/env node
// Write <site-dir>/version.json with the version the docs site describes: the
// root package version of the commit being published. The docs banner
// (docs/javascripts/docs-version-page.js) compares it with the version a
// visitor runs. Exits non-zero, writing nothing, when the version is missing
// or is not strict SemVer, so a bad publish fails instead of shipping a
// banner that never shows.
//
// Usage: node scripts/write-docs-version.mjs <site-dir> [package.json]

import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseVersion } from '../docs/javascripts/docs-version.js';

const defaultPackage = resolve(dirname(fileURLToPath(import.meta.url)), '../package.json');

export function writeDocsVersion(siteDir, packagePath = defaultPackage) {
  const { version } = JSON.parse(readFileSync(packagePath, 'utf8'));
  if (typeof version !== 'string' || !parseVersion(version)) {
    throw new Error(`${packagePath}: "version" is not a strict SemVer string: ${String(version)}`);
  }
  if (!statSync(siteDir).isDirectory()) throw new Error(`${siteDir} is not a directory`);
  const target = join(siteDir, 'version.json');
  writeFileSync(target, `${JSON.stringify({ version })}\n`);
  return target;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [siteDir, packagePath] = process.argv.slice(2);
  try {
    if (!siteDir) throw new Error('usage: write-docs-version.mjs <site-dir> [package.json]');
    console.log(`wrote ${writeDocsVersion(siteDir, packagePath)}`);
  } catch (error) {
    console.error(`write-docs-version: ${error.message}`);
    process.exit(1);
  }
}
