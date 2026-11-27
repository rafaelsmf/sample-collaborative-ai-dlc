// Page logic of the version banner, with the page, storage and network passed
// in so it can be tested (docs-version-banner.js wires in the real ones). The
// app links here with `?v=<installed version>` (frontend/src/lib/docsUrl.ts).
// The version these docs describe comes from `version.json` at the site root,
// written at build time by scripts/write-docs-version.mjs.

import { bannerModel, buildBanner, parseVersion } from './docs-version.js';

export const STORAGE_KEY = 'aidlc-docs-installed-version';

/**
 * The installed version from `?v=`, else the one remembered earlier in this
 * visit. A valid `?v=` replaces the remembered one. Storage may be missing or
 * throw (private mode); then the banner only works on the page that carries
 * `?v=`.
 * @param {{ location: { href: string }, storage: Storage | null }} page
 * @returns {string | null}
 */
export function readInstalledVersion({ location, storage }) {
  const fromUrl = new URL(location.href).searchParams.get('v');
  if (parseVersion(fromUrl)) {
    try {
      storage?.setItem(STORAGE_KEY, fromUrl);
    } catch {
      // Not remembered for the next page; this one still works.
    }
    return fromUrl;
  }
  try {
    const stored = storage?.getItem(STORAGE_KEY);
    return parseVersion(stored) ? stored : null;
  } catch {
    return null;
  }
}

/**
 * Add the banner to the page when it is due. Never throws: the banner is a
 * convenience and must not break the page.
 * @param {{
 *   location: { href: string },
 *   storage: Storage | null,
 *   fetch: (url: URL, init?: object) => Promise<{ ok: boolean, json: () => Promise<unknown> }>,
 *   document: Document,
 *   siteRoot: URL,
 * }} page
 * @returns {Promise<Element | null>} the banner that was added, if any
 */
export async function showVersionBanner(page) {
  try {
    const installedVersion = readInstalledVersion(page);
    if (!installedVersion) return null;

    const response = await page.fetch(new URL('version.json', page.siteRoot), {
      cache: 'no-cache',
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (!data || typeof data !== 'object') return null;

    const model = bannerModel({ installedVersion, latestVersion: data.version });
    const article = page.document.querySelector('article.md-content__inner');
    if (!model || !article || article.querySelector('.aidlc-docs-version-banner')) return null;
    const banner = buildBanner(page.document, model);
    article.prepend(banner);
    return banner;
  } catch {
    return null;
  }
}
