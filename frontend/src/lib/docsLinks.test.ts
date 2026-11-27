import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

// Every link to the documentation site goes through docsUrl() so the site
// learns the installed version. This scans the app source for the two ways to
// bypass it: the published site's address, and a GitHub link to a file under
// docs/ (the setup guide used to be linked that way, fixed to `main`).
const SRC = join(import.meta.dirname, '..');
const BYPASS = [
  /aws-samples\.github\.io/,
  /github\.com\/aws-samples\/sample-collaborative-ai-dlc\/(?:blob|tree|raw)\//,
];
const ALLOWED = new Set(['lib/docsUrl.ts']);

export function findDocsLinkBypasses(files: Iterable<[path: string, text: string]>): string[] {
  const found: string[] = [];
  for (const [path, text] of files) {
    if (ALLOWED.has(path)) continue;
    text.split('\n').forEach((line, index) => {
      if (BYPASS.some((pattern) => pattern.test(line))) found.push(`${path}:${index + 1}`);
    });
  }
  return found;
}

function* sourceFiles(dir: string): Generator<[string, string]> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* sourceFiles(full);
    else if (/\.(?:ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
      yield [relative(SRC, full), readFileSync(full, 'utf8')];
    }
  }
}

describe('docs links', () => {
  it('no component links to the docs site or to docs/ on GitHub without docsUrl()', () => {
    expect(findDocsLinkBypasses(sourceFiles(SRC))).toEqual([]);
  });

  it('flags a fixed link to the site or to a file on main', () => {
    const offenders = findDocsLinkBypasses([
      [
        'components/A.tsx',
        '<a href="https://aws-samples.github.io/sample-collaborative-ai-dlc/concepts/">x</a>',
      ],
      [
        'components/B.tsx',
        "const u = 'https://github.com/aws-samples/sample-collaborative-ai-dlc/blob/main/docs/x.md';",
      ],
      ['components/C.tsx', "const ok = docsUrl('concepts/architecture');"],
    ]);
    expect(offenders).toEqual(['components/A.tsx:1', 'components/B.tsx:1']);
  });
});
