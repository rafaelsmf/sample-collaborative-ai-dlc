// Reads `variable` blocks from a Terraform file and renders the reference page.
//
// This is a scanner for the subset of HCL the variables file uses, not a full
// parser: it finds each top-level `variable "name" { ... }` block, reads the
// `description`, `type`, `default` and `sensitive` attributes, and skips every
// nested block (`validation`). It throws on what it cannot read faithfully
// (heredocs, interpolated descriptions, a variable without a description)
// instead of publishing a wrong page.

import { GENERATED_MARKER, codeSpan, escapeCell } from './markdown.mjs';

const isSpace = (ch) => ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n';
const isIdent = (ch) => ch !== undefined && /[A-Za-z0-9_-]/.test(ch);
// `<<EOT` or `<<-EOT`, not a shift operator.
const isHeredocStart = (src, i) => /^<<-?[A-Za-z_]/.test(src.slice(i, i + 4));
const lineOf = (src, index) => src.slice(0, index).split('\n').length;

const fail = (src, index, message) => {
  throw new Error(`terraform variables: line ${lineOf(src, index)}: ${message}`);
};

// Index just past the string literal that starts at `start` (a double quote).
// Handles escapes and nested `${ ... }` / `%{ ... }` template sequences.
const skipString = (src, start) => {
  let i = start + 1;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '\\') i += 2;
    else if (ch === '"') return i + 1;
    else if ((ch === '$' || ch === '%') && src[i + 1] === '{') {
      if (src[i - 1] === ch && src[i - 2] !== '\\') i += 2; // `$${` is a literal
      else i = skipBraces(src, i + 1);
    } else i += 1;
  }
  return fail(src, start, 'unterminated string');
};

// Index just past the comment that starts at `start`, or `start` when none does.
const skipComment = (src, start) => {
  if (src[start] === '#' || (src[start] === '/' && src[start + 1] === '/')) {
    const end = src.indexOf('\n', start);
    return end === -1 ? src.length : end;
  }
  if (src[start] === '/' && src[start + 1] === '*') {
    const end = src.indexOf('*/', start + 2);
    return end === -1 ? fail(src, start, 'unterminated comment') : end + 2;
  }
  return start;
};

// Index just past the bracket that closes the one at `open`, any of ( [ {.
const skipBraces = (src, open) => {
  let depth = 0;
  let i = open;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '"') i = skipString(src, i);
    else if (isHeredocStart(src, i))
      fail(src, i, 'heredocs are not supported; use a single-line quoted string');
    else if (skipComment(src, i) !== i) i = skipComment(src, i);
    else {
      if ('([{'.includes(ch)) depth += 1;
      else if (')]}'.includes(ch)) depth -= 1;
      i += 1;
      if (depth === 0) return i;
    }
  }
  return fail(src, open, 'unbalanced brackets');
};

// Reads the attribute value that starts at `start`: everything up to the end
// of the line once all brackets are closed. Returns the verbatim text (with
// comments) and a copy without comments.
const readExpression = (src, start) => {
  let i = start;
  let depth = 0;
  let clean = '';
  while (i < src.length) {
    const ch = src[i];
    const afterComment = skipComment(src, i);
    if (afterComment !== i) {
      i = afterComment;
    } else if (ch === '\n' && depth === 0) {
      break;
    } else if (ch === '"') {
      const end = skipString(src, i);
      clean += src.slice(i, end);
      i = end;
    } else if (isHeredocStart(src, i)) {
      fail(src, i, 'heredocs are not supported; use a single-line quoted string');
    } else {
      if ('([{'.includes(ch)) depth += 1;
      else if (')]}'.includes(ch)) depth -= 1;
      clean += ch;
      i += 1;
    }
  }
  return { end: i, verbatim: src.slice(start, i).trim(), clean: clean.trim() };
};

// Collapses whitespace runs outside string literals into single spaces.
const inline = (text) => {
  let out = '';
  for (let i = 0; i < text.length;) {
    if (text[i] === '"') {
      const end = skipString(text, i);
      out += text.slice(i, end);
      i = end;
    } else if (isSpace(text[i])) {
      while (isSpace(text[i])) i += 1;
      out += ' ';
    } else {
      out += text[i];
      i += 1;
    }
  }
  return out.trim();
};

// Replaces every `{ ... }` body with `{…}` so a long object type fits a table cell.
const summarizeType = (text) => {
  let out = '';
  for (let i = 0; i < text.length;) {
    if (text[i] === '{') {
      out += '{…}';
      i = skipBraces(text, i);
    } else {
      out += text[i];
      i += 1;
    }
  }
  return out;
};

const ESCAPES = { n: '\n', t: '\t', r: '\r', '"': '"', '\\': '\\' };

// Value of a plain string literal; throws on template interpolation.
const decodeString = (literal, name, attribute) => {
  if (literal[0] !== '"' || skipString(literal, 0) !== literal.length) {
    throw new Error(`terraform variables: ${name}: ${attribute} must be a quoted string`);
  }
  const body = literal.slice(1, -1);
  let out = '';
  for (let i = 0; i < body.length;) {
    const ch = body[i];
    if (ch === '\\') {
      const next = body[i + 1];
      if (next === 'u') {
        out += String.fromCodePoint(Number.parseInt(body.slice(i + 2, i + 6), 16));
        i += 6;
      } else if (next in ESCAPES) {
        out += ESCAPES[next];
        i += 2;
      } else throw new Error(`terraform variables: ${name}: unsupported escape \\${next}`);
    } else if ((ch === '$' || ch === '%') && body[i + 1] === '{') {
      throw new Error(
        `terraform variables: ${name}: ${attribute} uses template syntax (\${ or %{); write a plain single-line quoted string`,
      );
    } else if ((ch === '$' || ch === '%') && body[i + 1] === ch && body[i + 2] === '{') {
      out += `${ch}{`;
      i += 3;
    } else {
      out += ch;
      i += 1;
    }
  }
  return out;
};

const parseBody = (src, from, to, name) => {
  const attributes = {};
  let i = from;
  while (i < to) {
    if (isSpace(src[i])) i += 1;
    else if (skipComment(src, i) !== i) i = skipComment(src, i);
    else if (isIdent(src[i])) {
      const start = i;
      while (isIdent(src[i])) i += 1;
      const key = src.slice(start, i);
      while (src[i] === ' ' || src[i] === '\t') i += 1;
      if (src[i] === '=') {
        if (key in attributes) fail(src, start, `variable "${name}" sets ${key} more than once`);
        const expression = readExpression(src, i + 1);
        attributes[key] = expression;
        i = expression.end;
      } else {
        // A nested block such as `validation { ... }`, possibly with labels.
        while (src[i] !== '{' && i < to) i = src[i] === '"' ? skipString(src, i) : i + 1;
        i = skipBraces(src, i);
      }
    } else fail(src, i, `unexpected character in variable "${name}"`);
  }
  return attributes;
};

/**
 * Variables declared in a Terraform source, in file order.
 *
 * @param {string} src contents of a `.tf` file
 * @returns {{ name: string, description: string, type: string, typeSummary: string,
 *   typeBlock: string | null, hasDefault: boolean, defaultValue: string | null,
 *   sensitive: boolean }[]}
 */
export const parseTerraformVariables = (source) => {
  const src = source.replace(/^\uFEFF/, '').replaceAll('\r\n', '\n');
  const variables = [];
  let i = 0;
  while (i < src.length) {
    if (isSpace(src[i])) i += 1;
    else if (skipComment(src, i) !== i) i = skipComment(src, i);
    else if (isIdent(src[i])) {
      const start = i;
      while (isIdent(src[i])) i += 1;
      const keyword = src.slice(start, i);
      while (src[i] !== '{' && i < src.length) i = src[i] === '"' ? skipString(src, i) : i + 1;
      const open = i;
      const close = skipBraces(src, open);
      if (keyword === 'variable') {
        const label = src.slice(start + keyword.length, open).match(/"([^"]+)"/);
        if (!label) fail(src, start, 'variable block without a name');
        variables.push(toVariable(label[1], parseBody(src, open + 1, close - 1, label[1])));
      }
      i = close;
    } else fail(src, i, 'unexpected character');
  }
  if (!variables.length) {
    throw new Error(
      'terraform variables: the source declares no variables; refusing to publish an empty page',
    );
  }
  const names = variables.map((variable) => variable.name);
  const duplicate = names.find((name, index) => names.indexOf(name) !== index);
  if (duplicate) throw new Error(`terraform variables: duplicate variable "${duplicate}"`);
  return variables;
};

const toVariable = (name, attributes) => {
  if (!attributes.description) {
    throw new Error(
      `terraform variables: variable "${name}" has no description; add one in terraform/variables.tf`,
    );
  }
  const description = decodeString(attributes.description.clean, name, 'description').trim();
  if (!description) {
    throw new Error(`terraform variables: variable "${name}" has an empty description`);
  }
  // Fail closed: anything but a literal `false` counts as sensitive.
  const sensitive = 'sensitive' in attributes && attributes.sensitive.clean !== 'false';
  // The type of a sensitive variable may not carry a default onto the page,
  // neither in the table nor in the shape block.
  const declaredType = attributes.type?.clean ?? 'any';
  const typeExpression = sensitive ? stripOptionalDefaults(declaredType) : declaredType;
  const type = inline(typeExpression);
  const multiline = typeExpression.includes('\n');
  return {
    name,
    description,
    type,
    typeSummary: multiline ? summarizeType(type) : type,
    typeBlock: multiline ? dedent(typeExpression.replace(/[ \t]+$/gm, '')) : null,
    hasDefault: 'default' in attributes,
    defaultValue: 'default' in attributes ? inline(attributes.default.clean) : null,
    sensitive,
  };
};

// Removes the indentation the first line lacks from the continuation lines.
const dedent = (text) => {
  const [first, ...rest] = text.split('\n');
  const indents = rest.filter((line) => line.trim()).map((line) => line.match(/^ */)[0].length);
  const strip = Math.min(...indents, Infinity);
  return [first, ...rest.map((line) => line.slice(Number.isFinite(strip) ? strip : 0))].join('\n');
};

// `optional(T, default)` -> `optional(T)`, so the type of a sensitive variable
// cannot carry a default value onto the page.
const stripOptionalDefaults = (text) => {
  let out = '';
  for (let i = 0; i < text.length;) {
    const call = /^optional\s*\(/.exec(text.slice(i, i + 40));
    if (text[i] === '"') {
      const end = skipString(text, i);
      out += text.slice(i, end);
      i = end;
    } else if (call) {
      const open = i + call[0].length - 1;
      const close = skipBraces(text, open);
      const args = text.slice(open + 1, close - 1);
      let depth = 0;
      let cut = args.length;
      for (let j = 0; j < args.length && cut === args.length;) {
        if (args[j] === '"') j = skipString(args, j);
        else {
          if ('([{'.includes(args[j])) depth += 1;
          else if (')]}'.includes(args[j])) depth -= 1;
          else if (args[j] === ',' && depth === 0) cut = j;
          j += 1;
        }
      }
      out += `optional(${stripOptionalDefaults(args.slice(0, cut))})`;
      i = close;
    } else {
      out += text[i];
      i += 1;
    }
  }
  return out;
};

const defaultCell = (variable) => {
  if (!variable.hasDefault) return 'Required';
  if (variable.sensitive) return 'Not shown (sensitive)';
  return codeSpan(variable.defaultValue);
};

/**
 * Markdown page for the variables of one Terraform file.
 *
 * @param {string} src contents of `terraform/variables.tf`
 * @param {{ source: string, command: string }} origin file path and regenerate command
 */
export const renderTerraformVariables = (src, { source, command }) => {
  const variables = parseTerraformVariables(src);
  const rows = variables.map((variable) => {
    const type = variable.typeBlock
      ? `${codeSpan(variable.typeSummary)}<br>[shape](#${variable.name})`
      : codeSpan(variable.typeSummary);
    return `| ${codeSpan(variable.name)} | ${type} | ${defaultCell(variable)} | ${escapeCell(variable.description)} |`;
  });
  const shapes = variables
    .filter((variable) => variable.typeBlock)
    .map((variable) => `### ${variable.name}\n\n\`\`\`hcl\n${variable.typeBlock}\n\`\`\``);
  return [
    GENERATED_MARKER(source, command),
    '# Terraform variables',
    `!!! note "Generated page"\n    This page is generated from \`${source}\`. Do not edit it by hand: change the variable in Terraform and run \`${command}\`.`,
    `These are the ${variables.length} input variables of the root Terraform module. Set them in a \`.tfvars\` file or with \`-var\`. A variable with a default is optional. The default of a sensitive variable is never shown.`,
    '## Variables',
    ['| Variable | Type | Default | Description |', '| --- | --- | --- | --- |', ...rows].join(
      '\n',
    ),
    ...(shapes.length ? ['## Structured types', ...shapes] : []),
  ]
    .join('\n\n')
    .concat('\n');
};
