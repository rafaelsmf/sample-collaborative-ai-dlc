import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  GENERATED_MARKER,
  GLOSSARY_PAGE,
  LOCALIZATION_VALUES,
  loadGlossary,
  renderGlossary,
} from '../../../scripts/generate-glossary.mjs';

const docsRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../docs');
const glossary = loadGlossary();

// Mirrors the Python-Markdown `toc` slug that Zensical uses for heading anchors,
// including the `_1` suffix for a repeated heading.
const slugify = (text) =>
  text
    .normalize('NFKD')
    .replace(/\P{ASCII}/gu, '')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[-\s]+/g, '-');

function anchorsOf(file) {
  const seen = new Map();
  const anchors = new Set();
  let fenced = false;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    const match = !fenced && /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (!match) continue;
    const text = match[1]
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/<[^>]+>/g, '')
      .replace(/[`*]/g, '');
    const slug = slugify(text);
    const count = seen.get(slug) ?? 0;
    seen.set(slug, count + 1);
    anchors.add(count ? `${slug}_${count}` : slug);
  }
  return anchors;
}

describe('glossary page', () => {
  it('is up to date with config/glossary.json', () => {
    expect(
      readFileSync(GLOSSARY_PAGE, 'utf8'),
      'docs/glossary.md is stale. Run: node scripts/generate-glossary.mjs',
    ).toBe(renderGlossary(glossary));
  });

  it('carries the generated marker', () => {
    expect(readFileSync(GLOSSARY_PAGE, 'utf8').startsWith(`${GENERATED_MARKER}\n`)).toBe(true);
  });

  it('lists every term exactly once', () => {
    const page = readFileSync(GLOSSARY_PAGE, 'utf8');
    for (const entry of glossary.terms) {
      expect(page.split(`\n### ${entry.term}\n`).length - 1, entry.id).toBe(1);
    }
  });
});

describe('glossary source', () => {
  const groupIds = new Set(glossary.groups.map((group) => group.id));

  it('has unique ids and terms, and every group has an entry', () => {
    const ids = glossary.terms.map((entry) => entry.id);
    const names = glossary.terms.map((entry) => entry.term.toLowerCase());
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(names).size).toBe(names.length);
    for (const group of glossary.groups) {
      expect(
        glossary.terms.some((entry) => entry.group === group.id),
        group.id,
      ).toBe(true);
    }
  });

  it.each(glossary.terms.map((entry) => [entry.id, entry]))('%s is well formed', (_id, entry) => {
    for (const field of ['id', 'term', 'definition', 'docs']) {
      expect(typeof entry[field], field).toBe('string');
      expect(entry[field].trim(), field).not.toBe('');
    }
    expect(entry.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(groupIds.has(entry.group), `unknown group ${entry.group}`).toBe(true);
    expect(LOCALIZATION_VALUES).toContain(entry.localization);
    if (entry.localization === 'translate') {
      expect(entry.ptBR, 'a translated term proposes a pt-BR label').toBeTruthy();
    }
    if (entry.ptBR !== undefined) expect(typeof entry.ptBR).toBe('string');
    if (entry.aliases !== undefined) {
      expect(Array.isArray(entry.aliases)).toBe(true);
      for (const alias of entry.aliases) expect(typeof alias).toBe('string');
    }
  });

  it.each(glossary.terms.map((entry) => [entry.id, entry.docs]))(
    '%s links to an existing docs page and heading',
    (_id, link) => {
      const [path, anchor] = link.split('#');
      expect(path).toMatch(/^[\w./-]+\.md$/);
      const file = resolve(docsRoot, path);
      expect(existsSync(file), `${path} does not exist under docs/`).toBe(true);
      if (anchor) {
        expect(anchorsOf(file), `${path} has no heading #${anchor}`).toContain(anchor);
      }
    },
  );
});

describe('glossary discoverability', () => {
  it('is in the docs navigation', () => {
    const config = readFileSync(resolve(docsRoot, '../zensical.toml'), 'utf8');
    expect(config).toMatch(/\{\s*"Glossary"\s*=\s*"glossary\.md"\s*\}/);
  });

  it('is linked from the docs home page', () => {
    expect(readFileSync(resolve(docsRoot, 'index.md'), 'utf8')).toContain('](glossary.md)');
  });
});
