// Pure helpers for the "your installation is older" banner (see
// docs-version-banner.js). Kept free of DOM and network access so the frontend
// test suite can import and test them. The strict version pattern below is
// duplicated in frontend/src/lib/docsUrl.ts; a frontend test keeps both in
// sync.

export const REPO_URL = 'https://github.com/aws-samples/sample-collaborative-ai-dlc';

const NUM = '(0|[1-9][0-9]{0,5})';
const IDENT = '[0-9A-Za-z-]{1,32}';
const SEMVER = new RegExp(`^${NUM}\\.${NUM}\\.${NUM}(?:-(${IDENT}(?:\\.${IDENT}){0,4}))?$`);
const PATH_SEGMENT = /^[a-z0-9][a-z0-9_-]{0,63}$/;

/**
 * Parse a strict SemVer string (no `v` prefix, no build metadata).
 * @param {unknown} value
 * @returns {{ major: number, minor: number, patch: number, prerelease: string | null } | null}
 */
export function parseVersion(value) {
  if (typeof value !== 'string' || value.length > 200) return null;
  const match = SEMVER.exec(value);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ?? null,
  };
}

/** True when `installed` belongs to an older major.minor line than `latest`. */
export function isOlderLine(installed, latest) {
  if (installed.major !== latest.major) return installed.major < latest.major;
  return installed.minor < latest.minor;
}

/**
 * Map a page path relative to the site root (for example
 * `using-the-platform/agent-sandboxing/`) to its Markdown source under
 * `docs/`, or null when the path is not a plain docs page.
 * @param {string} relativePath
 * @param {readonly string[]} indexPages Section directories whose page is `<dir>/index.md`.
 */
export function sourcePathForPage(relativePath, indexPages = []) {
  const trimmed = relativePath.replace(/\/+$/, '').replace(/\/index\.html$/, '');
  if (trimmed === '') return 'docs/index.md';
  const segments = trimmed.split('/');
  if (!segments.every((segment) => PATH_SEGMENT.test(segment))) return null;
  const page = segments.join('/');
  return indexPages.includes(page) ? `docs/${page}/index.md` : `docs/${page}.md`;
}

/**
 * Decide what the banner says. Returns null when no banner is due: no valid
 * installed version, an unreadable latest version, or an installation on the
 * same or a newer line than the site. A preview (pre-release) installation
 * gets the notice without a link: only stable `vX.Y.Z` tags are linked.
 * @returns {{ installed: string, latest: string, tagUrl: string | null } | null}
 */
export function bannerModel({ installedVersion, latestVersion, pagePath, indexPages = [] }) {
  const installed = parseVersion(installedVersion);
  const latest = parseVersion(latestVersion);
  if (!installed || !latest || !isOlderLine(installed, latest)) return null;
  const source = sourcePathForPage(pagePath, indexPages);
  return {
    installed: `v${installedVersion}`,
    latest: `v${latestVersion}`,
    tagUrl:
      installed.prerelease || !source ? null : `${REPO_URL}/blob/v${installedVersion}/${source}`,
  };
}

/**
 * Build the banner with `textContent` only: nothing from the URL or from
 * version.json is ever parsed as HTML.
 * @param {Document} doc
 */
export function buildBanner(doc, model) {
  const banner = doc.createElement('div');
  banner.className = 'admonition info aidlc-docs-version-banner';
  banner.setAttribute('role', 'note');
  const text = doc.createElement('p');
  text.textContent = `This page describes the latest version (${model.latest}). Your installation: ${model.installed}.`;
  if (model.tagUrl) {
    const link = doc.createElement('a');
    link.href = model.tagUrl;
    link.rel = 'noopener noreferrer';
    link.textContent = `See this page as of ${model.installed}`;
    text.append(' ', link);
  }
  banner.append(text);
  return banner;
}
