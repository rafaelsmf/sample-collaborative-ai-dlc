// The docs site banner lives in docs/javascripts (plain browser modules, not
// part of the app bundle); its logic is tested here because this is the
// project's jsdom test runner. The entry script (docs-version-banner.js) only
// passes the real page, storage and fetch to showVersionBanner.
// @ts-expect-error The docs scripts are untyped JavaScript.
import * as banner from '../../../docs/javascripts/docs-version.js';
// @ts-expect-error The docs scripts are untyped JavaScript.
import * as page from '../../../docs/javascripts/docs-version-page.js';

const { parseVersion, isOlderLine, bannerModel, buildBanner } = banner;
const { readInstalledVersion, showVersionBanner, STORAGE_KEY } = page;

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

describe('bannerModel', () => {
  const base = { latestVersion: '2.4.1' };

  it('points to the docs tree at the installed tag', () => {
    expect(bannerModel({ ...base, installedVersion: '2.2.0' })).toEqual({
      installed: 'v2.2.0',
      latest: 'v2.4.1',
      tagUrl: `${REPO}/tree/v2.2.0/docs/`,
    });
  });

  it('shows nothing on the same line, on a newer one, or without a valid version', () => {
    expect(bannerModel({ ...base, installedVersion: '2.4.0' })).toBeNull();
    expect(bannerModel({ ...base, installedVersion: '2.5.0' })).toBeNull();
    expect(bannerModel({ ...base, installedVersion: 'nonsense' })).toBeNull();
    expect(bannerModel({ ...base, installedVersion: null })).toBeNull();
    expect(bannerModel({ ...base, installedVersion: '2.2.0', latestVersion: 'x' })).toBeNull();
    expect(
      bannerModel({ ...base, installedVersion: '2.2.0', latestVersion: undefined }),
    ).toBeNull();
  });

  it('gives a pre-release the notice without a tag link', () => {
    expect(bannerModel({ ...base, installedVersion: '2.2.0-rc1' })).toEqual({
      installed: 'v2.2.0-rc1',
      latest: 'v2.4.1',
      tagUrl: null,
    });
  });
});

describe('buildBanner', () => {
  const model = {
    installed: 'v2.2.0',
    latest: 'v2.4.1',
    tagUrl: `${REPO}/tree/v2.2.0/docs/`,
  };

  it('states both versions and links to the tag', () => {
    const el = buildBanner(document, model) as HTMLElement;
    expect(el.textContent).toBe(
      'This page describes the latest version (v2.4.1). Your installation: v2.2.0. Browse the docs source as of v2.2.0',
    );
    const link = el.querySelector('a');
    expect(link?.getAttribute('href')).toBe(model.tagUrl);
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(el.getAttribute('aria-label')).toBe('Documentation version');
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

describe('the page logic', () => {
  const SITE_ROOT = new URL('https://docs.example/site/');
  const PAGE = 'https://docs.example/site/concepts/architecture/';

  const memoryStorage = (initial: Record<string, string> = {}) => {
    const data = new Map(Object.entries(initial));
    return {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    };
  };
  const brokenStorage = {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
  };
  const json = (body: unknown, ok = true) =>
    vi.fn().mockResolvedValue({ ok, json: () => Promise.resolve(body) });

  const setup = (href: string, options: { storage?: unknown; fetch?: unknown } = {}) => {
    document.body.innerHTML = '<article class="md-content__inner"><h1>Title</h1></article>';
    const fetchMock = options.fetch ?? json({ version: '2.4.1' });
    return {
      fetchMock,
      run: () =>
        showVersionBanner({
          location: { href },
          storage: 'storage' in options ? options.storage : memoryStorage(),
          fetch: fetchMock,
          document,
          siteRoot: SITE_ROOT,
        }),
      article: () => document.querySelector('article')!,
    };
  };

  it('adds the banner at the top of the article and reads version.json at the site root', async () => {
    const t = setup(`${PAGE}?v=2.2.0`);
    const added = await t.run();

    expect(added).not.toBeNull();
    expect(t.article().firstElementChild).toBe(added);
    expect(added?.textContent).toContain('Your installation: v2.2.0');
    expect(t.fetchMock).toHaveBeenCalledWith(new URL('https://docs.example/site/version.json'), {
      cache: 'no-cache',
    });
  });

  it('does nothing without a version, or when the installation is not older', async () => {
    const none = setup(PAGE);
    expect(await none.run()).toBeNull();
    expect(none.fetchMock).not.toHaveBeenCalled();

    const same = setup(`${PAGE}?v=2.4.0`);
    expect(await same.run()).toBeNull();
    expect(same.article().querySelector('.aidlc-docs-version-banner')).toBeNull();
  });

  it('remembers the version for the next page of the visit', async () => {
    const storage = memoryStorage();
    await setup(`${PAGE}?v=2.2.0`, { storage }).run();
    expect(storage.getItem(STORAGE_KEY)).toBe('2.2.0');

    const next = setup('https://docs.example/site/getting-started/setup/', { storage });
    expect(await next.run()).not.toBeNull();
  });

  it('prefers ?v over a remembered version, and ignores a bad ?v', () => {
    const storage = memoryStorage({ [STORAGE_KEY]: '2.1.0' });
    expect(readInstalledVersion({ location: { href: `${PAGE}?v=2.2.0` }, storage })).toBe('2.2.0');
    expect(storage.getItem(STORAGE_KEY)).toBe('2.2.0');
    expect(readInstalledVersion({ location: { href: `${PAGE}?v=bad%3Cb%3E` }, storage })).toBe(
      '2.2.0',
    );
  });

  it('ignores a remembered value that is not a version', () => {
    const storage = memoryStorage({ [STORAGE_KEY]: '<img src=x>' });
    expect(readInstalledVersion({ location: { href: PAGE }, storage })).toBeNull();
  });

  it('still works on the page with ?v when storage throws or is missing', async () => {
    expect(await setup(`${PAGE}?v=2.2.0`, { storage: brokenStorage }).run()).not.toBeNull();
    expect(await setup(`${PAGE}?v=2.2.0`, { storage: null }).run()).not.toBeNull();
    expect(await setup(PAGE, { storage: brokenStorage }).run()).toBeNull();
  });

  it.each([
    ['a 404', json({ message: 'Not Found' }, false)],
    ['null', json(null)],
    ['a string', json('2.4.1')],
    ['an empty object', json({})],
    ['a number as version', json({ version: 241 })],
    ['a bad version', json({ version: 'latest' })],
    ['an HTML-looking version', json({ version: '<img src=x onerror=alert(1)>' })],
  ])('shows nothing when version.json is %s', async (_name, fetch) => {
    const t = setup(`${PAGE}?v=2.2.0`, { fetch });
    expect(await t.run()).toBeNull();
    expect(t.article().querySelector('.aidlc-docs-version-banner')).toBeNull();
  });

  it('ignores extra fields in version.json', async () => {
    const t = setup(`${PAGE}?v=2.2.0`, {
      fetch: json({ version: '2.4.1', indexPages: 'not-an-array', other: { a: 1 } }),
    });
    expect(await t.run()).not.toBeNull();
  });

  it('shows nothing when the request or the JSON fails', async () => {
    expect(
      await setup(`${PAGE}?v=2.2.0`, {
        fetch: vi.fn().mockRejectedValue(new TypeError('Failed to fetch')),
      }).run(),
    ).toBeNull();
    expect(
      await setup(`${PAGE}?v=2.2.0`, {
        fetch: vi
          .fn()
          .mockResolvedValue({ ok: true, json: () => Promise.reject(new SyntaxError('x')) }),
      }).run(),
    ).toBeNull();
  });

  it('shows nothing on a page without an article, and never twice', async () => {
    const t = setup(`${PAGE}?v=2.2.0`);
    document.body.innerHTML = '<main></main>';
    expect(await t.run()).toBeNull();

    const again = setup(`${PAGE}?v=2.2.0`);
    await again.run();
    expect(await again.run()).toBeNull();
    expect(again.article().querySelectorAll('.aidlc-docs-version-banner')).toHaveLength(1);
  });
});
