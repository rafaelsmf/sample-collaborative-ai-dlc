// Markdown helpers shared by the reference page generators.

/** First line of every generated page: tells editors not to change it by hand. */
export const GENERATED_MARKER = (source, command) =>
  `<!-- GENERATED FILE: do not edit. Source: ${source}. Regenerate with \`${command}\`. -->`;

const htmlEscape = (text) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('|', '&#124;');

/**
 * Inline code that is safe inside a table cell. A backtick span cannot hold a
 * pipe without ending the cell, so those values use an HTML code element.
 */
export const codeSpan = (text) => {
  if (text.includes('|')) return `<code>${htmlEscape(text)}</code>`;
  const fence = '`'.repeat(Math.max(0, ...[...text.matchAll(/`+/g)].map((m) => m[0].length)) + 1);
  const pad = text.startsWith('`') || text.endsWith('`') ? ' ' : '';
  return `${fence}${pad}${text}${pad}${fence}`;
};

/**
 * Plain text for one table cell: newlines become spaces and the characters
 * that would end the cell, open HTML or start emphasis are escaped.
 */
export const escapeCell = (text) =>
  htmlEscape(text.replaceAll('\\', '\\\\'))
    .replaceAll('\r', '')
    .replaceAll('\n', ' ')
    .replaceAll('`', '\\`')
    .replaceAll('*', '\\*')
    .replaceAll('[', '\\[')
    .replaceAll(']', '\\]')
    .replace(/(?<![A-Za-z0-9])_|_(?![A-Za-z0-9])/g, '\\_')
    .replaceAll('&#124;', '\\|');

/**
 * Plain text for a paragraph: the cell escapes, plus the characters that would
 * turn the line into a heading, list, quote or rule when they start it, and
 * strikethrough.
 */
export const escapeParagraph = (text) =>
  escapeCell(text)
    .replaceAll('~', '\\~')
    .replace(/^(\s*)([#+-])/, '$1\\$2')
    .replace(/^(\s*\d+)([.)])/, '$1\\$2');
