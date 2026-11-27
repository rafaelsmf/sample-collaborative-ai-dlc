import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  GENERATED_MARKER,
  GLOSSARY_PAGE,
  loadGlossary,
  renderGlossary,
  validateGlossary,
} from '../../../scripts/generate-glossary.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const docsRoot = resolve(root, 'docs');
const glossary = loadGlossary();
// A checkout with autocrlf can turn the committed page into CRLF.
const committedPage = () => readFileSync(GLOSSARY_PAGE, 'utf8').replace(/\r\n/g, '\n');

// Mirrors the Python-Markdown `toc` slug that Zensical uses for heading anchors.
const slugify = (text) =>
  text
    .normalize('NFKD')
    .replace(/\P{ASCII}/gu, '')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[-\s]+/g, '-');

// The anchors of a Markdown document, with the `_1` suffix for a repeated heading
// and without headings inside code fences.
function anchorsOfMarkdown(markdown) {
  const seen = new Map();
  const anchors = new Set();
  let fenced = false;
  for (const line of markdown.split('\n')) {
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

const validFixture = () => ({
  groups: [{ id: 'method', title: 'Work and method' }],
  terms: [
    {
      id: 'intent',
      term: 'Intent',
      group: 'method',
      definition: 'One piece of work.',
      docs: 'concepts/execution.md#the-intent-lifecycle',
      localization: 'keep',
    },
    {
      id: 'space',
      term: 'Space',
      group: 'method',
      aliases: ['Project'],
      definition: 'Where intents run.',
      docs: 'using-the-platform/projects.md',
      localization: 'translate',
      ptBR: 'Espaço',
    },
  ],
});

const withTerm = (patch) => {
  const data = validFixture();
  Object.assign(data.terms[0], patch);
  return data;
};

describe('glossary page', () => {
  it('is up to date with config/glossary.json', () => {
    expect(
      committedPage(),
      'docs/glossary.md is stale. Run: node scripts/generate-glossary.mjs',
    ).toBe(renderGlossary(glossary));
  });

  it('is detected as stale when the data changes without regenerating', () => {
    const changed = structuredClone(glossary);
    changed.terms[0].definition += ' Changed.';
    expect(renderGlossary(changed)).not.toBe(committedPage());
  });

  it('carries the generated marker', () => {
    expect(committedPage().startsWith(`${GENERATED_MARKER}\n`)).toBe(true);
  });

  it('lists every term exactly once', () => {
    const page = committedPage();
    for (const entry of glossary.terms) {
      expect(page.split(`\n### ${entry.term}\n`).length - 1, entry.id).toBe(1);
    }
  });

  it('has no raw HTML tag outside code spans', () => {
    const text = committedPage().replace(/`[^`]*`/g, '');
    expect(text.replace(GENERATED_MARKER, '')).not.toMatch(/<[/!A-Za-z]/);
  });
});

describe('validateGlossary', () => {
  it('accepts the committed glossary and a minimal valid one', () => {
    expect(() => validateGlossary(glossary)).not.toThrow();
    expect(() => validateGlossary(validFixture())).not.toThrow();
  });

  it('accepts a version marker in a code span', () => {
    expect(() =>
      validateGlossary(withTerm({ definition: 'Shown as `AI-DLC v<version>`.' })),
    ).not.toThrow();
  });

  const bad = [
    ['a null top level', () => null, /top level/],
    ['an array top level', () => [], /top level/],
    ['missing groups', () => ({ terms: validFixture().terms }), /"groups"/],
    ['missing terms', () => ({ groups: validFixture().groups }), /"terms"/],
    ['an empty terms list', () => ({ groups: validFixture().groups, terms: [] }), /"terms"/],
    [
      'a group without a title',
      () => {
        const data = validFixture();
        delete data.groups[0].title;
        return data;
      },
      /"title"/,
    ],
    [
      'a duplicate group id',
      () => {
        const data = validFixture();
        data.groups.push({ ...data.groups[0] });
        return data;
      },
      /duplicate group/,
    ],
    [
      'a group without terms',
      () => {
        const data = validFixture();
        data.groups.push({ id: 'empty', title: 'Empty' });
        return data;
      },
      /has no terms/,
    ],
    ['a missing term name', () => withTerm({ term: '' }), /"term"/],
    ['a missing definition', () => withTerm({ definition: '  ' }), /"definition"/],
    ['a missing docs link', () => withTerm({ docs: undefined }), /"docs"/],
    [
      'a docs link that is not a .md path',
      () => withTerm({ docs: 'https://example.com/a' }),
      /"docs"/,
    ],
    ['an id that is not kebab-case', () => withTerm({ id: 'Bad_Id' }), /"id"/],
    ['a duplicate id', () => withTerm({ id: 'space' }), /duplicate id/],
    ['an unknown group', () => withTerm({ group: 'nope' }), /unknown group/],
    ['an unknown localization value', () => withTerm({ localization: 'maybe' }), /"localization"/],
    ['a translated term without ptBR', () => withTerm({ localization: 'translate' }), /ptBR/],
    ['an empty ptBR', () => withTerm({ ptBR: '' }), /ptBR/],
    ['aliases that are not an array', () => withTerm({ aliases: 'Case' }), /"aliases"/],
    ['an empty alias', () => withTerm({ aliases: [''] }), /"aliases"/],
    ['a duplicate term name', () => withTerm({ term: 'space' }), /already used/],
    ['an alias equal to another term', () => withTerm({ aliases: ['Space'] }), /already used/],
    ['an alias repeated across terms', () => withTerm({ aliases: ['Project'] }), /already used/],
    ['a newline in the definition', () => withTerm({ definition: 'one\ntwo' }), /newline/],
    ['a newline in the term', () => withTerm({ term: 'In\ntent' }), /newline/],
    ['a pipe in the definition', () => withTerm({ definition: 'a | b' }), /"\|"/],
    ['a pipe in the term', () => withTerm({ term: 'a|b' }), /"\|"/],
    [
      'a leading # in the definition',
      () => withTerm({ definition: '# Heading' }),
      /start with "#"/,
    ],
    ['a leading # in the term', () => withTerm({ term: '#Intent' }), /start with "#"/],
    [
      'a raw tag in the definition',
      () => withTerm({ definition: 'Shown as AI-DLC v<version>.' }),
      /raw <\.\.\.>/,
    ],
    ['a raw closing tag in an alias', () => withTerm({ aliases: ['</b>'] }), /raw <\.\.\.>/],
  ];

  it.each(bad)('rejects %s', (_name, build, message) => {
    expect(() => validateGlossary(build())).toThrow(message);
  });
});

describe('generator command line', () => {
  const run = (args) =>
    spawnSync(process.execPath, [join(root, 'scripts/generate-glossary.mjs'), ...args], {
      encoding: 'utf8',
    });
  const inTempDir = (body) => {
    const dir = mkdtempSync(join(tmpdir(), 'glossary-'));
    try {
      body(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  it('--check passes on the committed files', () => {
    expect(run(['--check']).status).toBe(0);
  });

  it('--check accepts a CRLF copy of the page', () => {
    inTempDir((dir) => {
      const page = join(dir, 'glossary.md');
      writeFileSync(page, committedPage().replace(/\n/g, '\r\n'));
      expect(run(['--check', '--page', page]).status).toBe(0);
    });
  });

  it('--check fails on an edited or missing page', () => {
    inTempDir((dir) => {
      const page = join(dir, 'glossary.md');
      writeFileSync(page, `${committedPage()}\nEdited by hand.\n`);
      const edited = run(['--check', '--page', page]);
      expect(edited.status).toBe(1);
      expect(edited.stderr).toMatch(/stale/);
      const missing = run(['--check', '--page', join(dir, 'missing.md')]);
      expect(missing.status).toBe(1);
      expect(missing.stderr).toMatch(/stale/);
    });
  });

  it('exits 1 on invalid data and says which rule failed', () => {
    inTempDir((dir) => {
      const source = join(dir, 'glossary.json');
      writeFileSync(source, JSON.stringify(withTerm({ localization: 'maybe' })));
      const result = run(['--check', '--source', source]);
      expect(result.status).toBe(1);
      expect(result.stderr).toMatch(/localization/);
    });
  });

  it('refuses --source and --page without --check, and leaves the page alone', () => {
    inTempDir((dir) => {
      const source = join(dir, 'glossary.json');
      writeFileSync(source, JSON.stringify(validFixture()));
      const before = committedPage();
      for (const args of [
        ['--source', source],
        ['--page', join(dir, 'glossary.md')],
      ]) {
        const result = run(args);
        expect(result.status).toBe(1);
        expect(result.stderr).toMatch(/only allowed with --check/);
      }
      expect(committedPage()).toBe(before);
      expect(existsSync(join(dir, 'glossary.md'))).toBe(false);
    });
  });

  it('needs a path after --source', () => {
    const result = run(['--check', '--source']);
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/needs a file path/);
  });
});

describe('docs links', () => {
  it.each(glossary.terms.map((entry) => [entry.id, entry.docs]))(
    '%s links to an existing docs page and heading',
    (_id, link) => {
      const [path, anchor] = link.split('#');
      const file = resolve(docsRoot, path);
      expect(existsSync(file), `${path} does not exist under docs/`).toBe(true);
      if (anchor) {
        const anchors = anchorsOfMarkdown(readFileSync(file, 'utf8').replace(/\r\n/g, '\n'));
        expect(anchors, `${path} has no heading #${anchor}`).toContain(anchor);
      }
    },
  );
});

describe('heading anchors', () => {
  it('slugifies like the docs toolchain', () => {
    expect(slugify('Human gates, park and resume')).toBe('human-gates-park-and-resume');
    expect(slugify('The platform-admin role')).toBe('the-platform-admin-role');
    expect(slugify('Café  au lait')).toBe('cafe-au-lait');
    expect(slugify('日本語')).toBe('');
  });

  it('suffixes a repeated heading with _1, _2', () => {
    const anchors = anchorsOfMarkdown('# A\n\n## Components\n\n## Components\n\n### Components\n');
    expect([...anchors]).toEqual(['a', 'components', 'components_1', 'components_2']);
  });

  it('ignores headings inside code fences', () => {
    const anchors = anchorsOfMarkdown(
      '# Real\n\n```bash\n# not a heading\n```\n\n~~~\n## nor this\n~~~\n\n## After\n',
    );
    expect([...anchors]).toEqual(['real', 'after']);
  });

  it('strips links, code and emphasis from the heading text', () => {
    const anchors = anchorsOfMarkdown('## The `foo` **bar** [baz](x.md)\n');
    expect([...anchors]).toEqual(['the-foo-bar-baz']);
  });
});

describe('glossary discoverability', () => {
  it('is in the docs navigation', () => {
    const config = readFileSync(resolve(root, 'zensical.toml'), 'utf8');
    expect(config).toMatch(/\{\s*"Glossary"\s*=\s*"glossary\.md"\s*\}/);
  });

  it('is linked from the docs home page', () => {
    expect(readFileSync(resolve(docsRoot, 'index.md'), 'utf8')).toContain('](glossary.md)');
  });
});
