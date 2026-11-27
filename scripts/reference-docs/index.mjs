// Generated reference pages: which source each page comes from and how to
// render it. `scripts/generate-reference-docs.mjs` writes them and the
// `generated-reference-docs` test in lambda/shared fails when they are stale.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderMcpTools } from './mcp-tools.mjs';
import { renderTerraformVariables } from './terraform-variables.mjs';

export const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const REGENERATE_COMMAND = 'npm run docs:reference';

/** Each page: the file it is committed as, its source files and its renderer. */
export const REFERENCE_PAGES = [
  {
    path: 'docs/reference/terraform-variables.md',
    render: (read) =>
      renderTerraformVariables(read('terraform/variables.tf'), {
        source: 'terraform/variables.tf',
        command: REGENERATE_COMMAND,
      }),
  },
  {
    path: 'docs/reference/mcp-tools.md',
    render: (read) =>
      renderMcpTools(read('lambda/mcp-tools/gateway-tools.json'), {
        source: 'lambda/mcp-tools/gateway-tools.json',
        command: REGENERATE_COMMAND,
      }),
  },
];

const readFromRoot = (root) => (path) => readFileSync(`${root}${path}`, 'utf8');

/**
 * Renders every page in memory.
 *
 * @param {{ read?: (path: string) => string, root?: string }} [options] `read`
 *   returns the contents of a repo-relative source file
 * @returns {Map<string, string>} repo-relative page path to contents
 */
export const generateReferencePages = ({ root = REPO_ROOT, read = readFromRoot(root) } = {}) =>
  new Map(REFERENCE_PAGES.map((page) => [page.path, page.render(read)]));

/**
 * Pages whose committed contents differ from what the sources generate.
 *
 * @returns {string[]} repo-relative paths, empty when everything is current
 */
export const stalePages = ({ root = REPO_ROOT, read } = {}) => {
  const readCommitted = readFromRoot(root);
  const stale = [];
  for (const [path, content] of generateReferencePages({ root, read })) {
    let committed = null;
    try {
      committed = readCommitted(path);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    if (committed !== content) stale.push(path);
  }
  return stale;
};

/** Message that says how to fix stale pages. */
export const staleMessage = (stale) =>
  `Generated reference pages are out of date: ${stale.join(', ')}. ` +
  `Run \`${REGENERATE_COMMAND}\` and commit the result.`;

export const writeReferencePages = ({ root = REPO_ROOT, read } = {}) => {
  const pages = generateReferencePages({ root, read });
  for (const [path, content] of pages) writeFileSync(`${root}${path}`, content);
  return [...pages.keys()];
};
