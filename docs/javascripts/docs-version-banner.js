// Shows a note on a docs page when the visitor comes from an installation
// older than the version these docs describe. The app links here with
// `?v=<installed version>` (frontend/src/lib/docsUrl.ts). The version that
// the site describes comes from `version.json` at the site root, written by
// the docs workflow from the root package.json at build time. Without that
// file (for example a local `zensical build`) nothing is shown.

import { bannerModel, buildBanner, parseVersion } from './docs-version.js';

const STORAGE_KEY = 'aidlc-docs-installed-version';

function readInstalledVersion() {
  // Remember the version for the rest of the visit: the app's link lands on
  // one page, and the reader then follows the site's own links.
  const fromUrl = new URL(location.href).searchParams.get('v');
  if (parseVersion(fromUrl)) {
    try {
      sessionStorage.setItem(STORAGE_KEY, fromUrl);
    } catch {
      // Storage may be unavailable; the banner then only shows on this page.
    }
    return fromUrl;
  }
  try {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    return parseVersion(stored) ? stored : null;
  } catch {
    return null;
  }
}

async function run() {
  const installedVersion = readInstalledVersion();
  if (!installedVersion) return;

  const siteRoot = new URL('../', import.meta.url);
  if (!location.pathname.startsWith(siteRoot.pathname)) return;
  const response = await fetch(new URL('version.json', siteRoot), { cache: 'no-cache' });
  if (!response.ok) return;
  const { version, indexPages } = await response.json();

  const model = bannerModel({
    installedVersion,
    latestVersion: version,
    pagePath: location.pathname.slice(siteRoot.pathname.length),
    indexPages: Array.isArray(indexPages) ? indexPages : [],
  });
  const article = document.querySelector('article.md-content__inner');
  if (model && article) article.prepend(buildBanner(document, model));
}

run().catch(() => {
  // The banner is a convenience: never let it break the page.
});
