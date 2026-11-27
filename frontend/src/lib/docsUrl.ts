// The one place that builds links to the published documentation site.
// Every help link in the app goes through `docsUrl`, so the site always
// learns which version the visitor runs and can say when a page describes a
// newer one (docs/javascripts/docs-version-banner.js). A test fails when a
// link to the site bypasses it.

export const DOCS_SITE_URL = 'https://aws-samples.github.io/sample-collaborative-ai-dlc/';

/** Query parameter that carries the installed version to the docs site. */
export const DOCS_VERSION_PARAM = 'v';

// Strict SemVer without `v` prefix or build metadata. Same pattern as
// docs/javascripts/docs-version.js, which re-validates what the URL carries.
const NUM = '(?:0|[1-9][0-9]{0,5})';
const IDENT = '[0-9A-Za-z-]{1,32}';
const VERSION = new RegExp(`^${NUM}\\.${NUM}\\.${NUM}(?:-${IDENT}(?:\\.${IDENT}){0,4})?$`);

export const isDocsVersion = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 200 && VERSION.test(value);

/**
 * Link to a page of the documentation site.
 *
 * @param path A plain page path relative to `docs/`, with or without `.md` or
 *   a trailing slash (`using-the-platform/agent-sandboxing`). Not a URL, and
 *   no query string or `#anchor` (use `anchor`); a path that would leave the
 *   site, or contains `?`, `#` or `\`, throws.
 * @param anchor Heading anchor on that page, with or without `#`.
 * @param version Installed version; defaults to the one baked into this build.
 *   Omitted from the URL when it is not a valid version.
 */
export function docsUrl(
  path: string,
  anchor?: string,
  version: string | undefined = import.meta.env.VITE_APP_VERSION,
): string {
  if (/[?#\\]/.test(path)) throw new Error(`Not a plain docs page path: ${path}`);
  const page = path
    .replace(/^\/+/, '')
    .replace(/\.md$/, '')
    .replace(/(^|\/)index$/, '$1')
    .replace(/\/+$/, '');
  const url = new URL(page ? `${page}/` : '', DOCS_SITE_URL);
  if (!url.href.startsWith(DOCS_SITE_URL)) throw new Error(`Not a docs page path: ${path}`);
  if (isDocsVersion(version)) url.searchParams.set(DOCS_VERSION_PARAM, version);
  const id = anchor?.replace(/^#/, '');
  if (id) url.hash = encodeURIComponent(id);
  return url.toString();
}
