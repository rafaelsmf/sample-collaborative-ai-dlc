// Pure helpers for the "your installation is older" banner (see
// docs-version-page.js). Free of network and page state so the frontend test
// suite can import and test them. The strict version pattern below is
// duplicated in frontend/src/lib/docsUrl.ts; a frontend test keeps both in
// sync.

export const REPO_URL = 'https://github.com/aws-samples/sample-collaborative-ai-dlc';

const NUM = '(0|[1-9][0-9]{0,5})';
const IDENT = '[0-9A-Za-z-]{1,32}';
const SEMVER = new RegExp(`^${NUM}\\.${NUM}\\.${NUM}(?:-(${IDENT}(?:\\.${IDENT}){0,4}))?$`);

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
 * Decide what the banner says. Returns null when no banner is due: no valid
 * installed version, an unreadable latest version, or an installation on the
 * same or a newer line than the site. The link goes to the `docs/` tree at the
 * installed tag, not to the same page: the page may not exist yet at that tag,
 * and nothing at build time says which pages do. A preview (pre-release)
 * installation gets the notice without a link: only stable `vX.Y.Z` tags are
 * linked.
 * @returns {{ installed: string, latest: string, tagUrl: string | null } | null}
 */
export function bannerModel({ installedVersion, latestVersion }) {
  const installed = parseVersion(installedVersion);
  const latest = parseVersion(latestVersion);
  if (!installed || !latest || !isOlderLine(installed, latest)) return null;
  return {
    installed: `v${installedVersion}`,
    latest: `v${latestVersion}`,
    tagUrl: installed.prerelease ? null : `${REPO_URL}/tree/v${installedVersion}/docs/`,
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
  banner.setAttribute('aria-label', 'Documentation version');
  const text = doc.createElement('p');
  text.textContent = `This page describes the latest version (${model.latest}). Your installation: ${model.installed}.`;
  if (model.tagUrl) {
    const link = doc.createElement('a');
    link.href = model.tagUrl;
    link.rel = 'noopener noreferrer';
    link.textContent = `Browse the docs source as of ${model.installed}`;
    text.append(' ', link);
  }
  banner.append(text);
  return banner;
}
