import { describe, expect, it } from 'vitest';
import { DOCS_SITE_URL, docsUrl, isDocsVersion } from './docsUrl';
// @ts-expect-error The docs scripts are untyped JavaScript.
import { parseVersion } from '../../../docs/javascripts/docs-version.js';

describe('docsUrl', () => {
  it('links to a page of the site with the installed version', () => {
    expect(docsUrl('using-the-platform/agent-sandboxing', undefined, '2.4.1')).toBe(
      `${DOCS_SITE_URL}using-the-platform/agent-sandboxing/?v=2.4.1`,
    );
  });

  it('keeps the anchor after the version', () => {
    expect(
      docsUrl('using-the-platform/agent-sandboxing', 'domains-for-each-harness', '2.4.1'),
    ).toBe(`${DOCS_SITE_URL}using-the-platform/agent-sandboxing/?v=2.4.1#domains-for-each-harness`);
    expect(docsUrl('getting-started/setup', '#codecommit-code-host', '2.4.1')).toBe(
      `${DOCS_SITE_URL}getting-started/setup/?v=2.4.1#codecommit-code-host`,
    );
  });

  it('accepts a source path, a trailing slash and section indexes', () => {
    const page = `${DOCS_SITE_URL}concepts/architecture/?v=2.4.1`;
    expect(docsUrl('concepts/architecture.md', undefined, '2.4.1')).toBe(page);
    expect(docsUrl('/concepts/architecture/', undefined, '2.4.1')).toBe(page);
    expect(docsUrl('concepts/index.md', undefined, '2.4.1')).toBe(
      `${DOCS_SITE_URL}concepts/?v=2.4.1`,
    );
    expect(docsUrl('', undefined, '2.4.1')).toBe(`${DOCS_SITE_URL}?v=2.4.1`);
  });

  it('uses the version of this build by default', () => {
    expect(docsUrl('concepts/architecture')).toBe(
      `${DOCS_SITE_URL}concepts/architecture/?v=${import.meta.env.VITE_APP_VERSION}`,
    );
  });

  it('leaves the version out when it is missing or malformed', () => {
    const bare = `${DOCS_SITE_URL}concepts/architecture/`;
    expect(docsUrl('concepts/architecture', undefined, '')).toBe(bare);
    expect(docsUrl('concepts/architecture', undefined, 'main')).toBe(bare);
    expect(docsUrl('concepts/architecture', undefined, '2.4.1&x=<script>')).toBe(bare);
  });

  it('encodes the anchor and refuses a path that leaves the site', () => {
    expect(docsUrl('concepts/architecture', 'a b"c', '2.4.1')).toBe(
      `${DOCS_SITE_URL}concepts/architecture/?v=2.4.1#a%20b%22c`,
    );
    expect(() => docsUrl('../../elsewhere')).toThrow();
    expect(() => docsUrl('concepts/architecture?x=1')).toThrow();
    expect(() => docsUrl('concepts/architecture#a')).toThrow();
    expect(() => docsUrl('concepts\\architecture')).toThrow();
  });
});

describe('isDocsVersion', () => {
  it('accepts exactly what the docs site banner accepts', () => {
    const samples = [
      '2.4.1',
      '2.5.0-preview0',
      '2.0.0-test',
      '2.2.0-rc.1',
      '0.0.0',
      '',
      '2.4',
      'v2.4.1',
      '2.4.1+build',
      '02.4.1',
      '2.4.1-',
      '2.4.1-<b>',
      '1234567.0.0',
      '2.4.1-' + 'a'.repeat(33),
      ' 2.4.1',
      '2.4.1\n',
    ];
    for (const sample of samples) {
      expect([sample, isDocsVersion(sample)]).toEqual([sample, parseVersion(sample) !== null]);
    }
  });
});
