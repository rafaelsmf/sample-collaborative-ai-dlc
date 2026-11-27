// The docs site banner lives in docs/javascripts (plain browser modules, not
// part of the app bundle); its pure logic is tested here because this is the
// project's jsdom test runner.
// @ts-expect-error The docs scripts are untyped JavaScript.
import * as banner from '../../../docs/javascripts/docs-version.js';

const { parseVersion, isOlderLine, sourcePathForPage, bannerModel, buildBanner } = banner;

const REPO = 'https://github.com/aws-samples/sample-collaborative-ai-dlc';

describe('parseVersion', () => {
  it('reads releases and pre-releases', () => {
    expect(parseVersion('2.4.1')).toEqual({ major: 2, minor: 4, patch: 1, prerelease: null });
    expect(parseVersion('2.5.0-preview0')).toEqual({
      major: 2,
      minor: 5,
      patch: 0,
      prerelease: 'preview0',
    });
  });

  it.each([
    '',
    '2.4',
    'v2.4.1',
    '2.4.1+build',
    '02.4.1',
    '2.4.1-',
    '2.4.1-<script>',
    '2.4.1 ',
    '2.4.1\n',
    '1234567.0.0',
    '2.4.1-' + 'a'.repeat(33),
    '2.4.1/../x',
    'javascript:alert(1)',
  ])('rejects %j', (value) => {
    expect(parseVersion(value)).toBeNull();
  });

  it('rejects values that are not strings', () => {
    expect(parseVersion(null)).toBeNull();
    expect(parseVersion(undefined)).toBeNull();
    expect(parseVersion(2.4)).toBeNull();
  });
});

describe('isOlderLine', () => {
  const older = (a: string, b: string) => isOlderLine(parseVersion(a), parseVersion(b));

  it('compares major.minor lines, not patches', () => {
    expect(older('2.2.0', '2.4.1')).toBe(true);
    expect(older('1.9.9', '2.0.0')).toBe(true);
    expect(older('2.4.0', '2.4.1')).toBe(false);
    expect(older('2.4.1', '2.4.1')).toBe(false);
    expect(older('2.5.0', '2.4.1')).toBe(false);
    expect(older('3.0.0', '2.9.0')).toBe(false);
  });
});

describe('sourcePathForPage', () => {
  it('maps site paths to the Markdown source', () => {
    expect(sourcePathForPage('using-the-platform/agent-sandboxing/')).toBe(
      'docs/using-the-platform/agent-sandboxing.md',
    );
    expect(sourcePathForPage('overview-video/index.html')).toBe('docs/overview-video.md');
    expect(sourcePathForPage('')).toBe('docs/index.md');
  });

  it('maps a section to its index page only when the site says it has one', () => {
    expect(sourcePathForPage('concepts/', ['concepts'])).toBe('docs/concepts/index.md');
    expect(sourcePathForPage('concepts/architecture/', ['concepts'])).toBe(
      'docs/concepts/architecture.md',
    );
  });

  it.each(['../secrets/', 'a//b/', 'A/B/', 'x/%2e%2e/', 'a b/', 'a?b/', 'a#b/', 'a.md/'])(
    'refuses %j',
    (path) => {
      expect(sourcePathForPage(path)).toBeNull();
    },
  );
});

describe('bannerModel', () => {
  const base = { latestVersion: '2.4.1', pagePath: 'using-the-platform/agent-sandboxing/' };

  it('points to the page at the installed tag', () => {
    expect(bannerModel({ ...base, installedVersion: '2.2.0' })).toEqual({
      installed: 'v2.2.0',
      latest: 'v2.4.1',
      tagUrl: `${REPO}/blob/v2.2.0/docs/using-the-platform/agent-sandboxing.md`,
    });
  });

  it('shows nothing on the same line, on a newer one, or without a valid version', () => {
    expect(bannerModel({ ...base, installedVersion: '2.4.0' })).toBeNull();
    expect(bannerModel({ ...base, installedVersion: '2.5.0' })).toBeNull();
    expect(bannerModel({ ...base, installedVersion: 'nonsense' })).toBeNull();
    expect(bannerModel({ ...base, installedVersion: null })).toBeNull();
    expect(bannerModel({ ...base, installedVersion: '2.2.0', latestVersion: 'x' })).toBeNull();
  });

  it('gives a pre-release the notice without a tag link', () => {
    expect(bannerModel({ ...base, installedVersion: '2.2.0-rc1' })).toEqual({
      installed: 'v2.2.0-rc1',
      latest: 'v2.4.1',
      tagUrl: null,
    });
  });

  it('drops the link for a path that is not a docs page', () => {
    expect(
      bannerModel({ ...base, installedVersion: '2.2.0', pagePath: '../x/' })?.tagUrl,
    ).toBeNull();
  });
});

describe('buildBanner', () => {
  const model = {
    installed: 'v2.2.0',
    latest: 'v2.4.1',
    tagUrl: `${REPO}/blob/v2.2.0/docs/concepts/architecture.md`,
  };

  it('states both versions and links to the tag', () => {
    const el = buildBanner(document, model) as HTMLElement;
    expect(el.textContent).toBe(
      'This page describes the latest version (v2.4.1). Your installation: v2.2.0. See this page as of v2.2.0',
    );
    const link = el.querySelector('a');
    expect(link?.getAttribute('href')).toBe(model.tagUrl);
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('renders without a link when there is no tag URL', () => {
    const el = buildBanner(document, { ...model, tagUrl: null }) as HTMLElement;
    expect(el.querySelector('a')).toBeNull();
    expect(el.textContent).toBe(
      'This page describes the latest version (v2.4.1). Your installation: v2.2.0.',
    );
  });

  it('never interprets text as HTML', () => {
    const el = buildBanner(document, {
      installed: '<img src=x onerror=alert(1)>',
      latest: 'v2.4.1',
      tagUrl: null,
    }) as HTMLElement;
    expect(el.querySelector('img')).toBeNull();
    expect(el.textContent).toContain('<img src=x onerror=alert(1)>');
  });
});
