// Entry point loaded by every docs page (extra_javascript in zensical.toml):
// wires the real page, storage and network into docs-version-page.js.

import { showVersionBanner } from './docs-version-page.js';

let storage = null;
try {
  storage = sessionStorage;
} catch {
  // Access to storage can be denied outright.
}

showVersionBanner({
  location,
  storage,
  fetch: (url, init) => fetch(url, init),
  document,
  siteRoot: new URL('../', import.meta.url),
});
