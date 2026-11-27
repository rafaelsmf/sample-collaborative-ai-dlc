import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import {
  REFERENCE_PAGES,
  REGENERATE_COMMAND,
  REPO_ROOT,
  generateReferencePages,
  stalePages,
  staleMessage,
  writeReferencePages,
} from '../../../scripts/reference-docs/index.mjs';
import { renderMcpTools } from '../../../scripts/reference-docs/mcp-tools.mjs';
import {
  parseTerraformVariables,
  renderTerraformVariables,
} from '../../../scripts/reference-docs/terraform-variables.mjs';

const readRepoFile = (path) => readFileSync(`${REPO_ROOT}${path}`, 'utf8');
const origin = { source: 'terraform/variables.tf', command: REGENERATE_COMMAND };
const tableRows = (page) => page.split('\n').filter((line) => line.startsWith('| `'));
const cellCount = (row) => row.split(/(?<!\\)\|/).length - 2;

describe('Generated reference pages', () => {
  it('match what the sources generate', () => {
    const stale = stalePages();
    expect(stale, staleMessage(stale)).toEqual([]);
  });

  it('are byte-identical when generated twice', () => {
    expect(generateReferencePages()).toEqual(generateReferencePages());
  });

  it('start with the generated marker and name the regenerate command', () => {
    for (const { path } of REFERENCE_PAGES) {
      const [first] = readRepoFile(path).split('\n');
      expect(first).toContain('GENERATED FILE: do not edit');
      expect(first).toContain(REGENERATE_COMMAND);
    }
  });

  it('fail when a source changes and the page is not regenerated', () => {
    const read = (path) =>
      path === 'terraform/variables.tf'
        ? `${readRepoFile(path)}\nvariable "brand_new" {\n  description = "Added later"\n  type = string\n  default = "x"\n}\n`
        : readRepoFile(path);
    const stale = stalePages({ read });
    expect(stale).toContain('docs/reference/terraform-variables.md');
    expect(staleMessage(stale)).toContain(`Run \`${REGENERATE_COMMAND}\``);
  });

  it('are written to disk and then no longer stale, also when written twice', () => {
    const root = `${mkdtempSync(`${tmpdir()}/reference-docs-`)}/`;
    try {
      mkdirSync(`${root}docs/reference`, { recursive: true });
      const paths = writeReferencePages({ root, read: readRepoFile });
      expect(stalePages({ root, read: readRepoFile })).toEqual([]);
      const first = paths.map((path) => readFileSync(`${root}${path}`, 'utf8'));
      writeReferencePages({ root, read: readRepoFile });
      expect(paths.map((path) => readFileSync(`${root}${path}`, 'utf8'))).toEqual(first);
      for (const path of paths) expect(first[paths.indexOf(path)]).toBe(readRepoFile(path));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('report a page that was never committed as stale', () => {
    expect(stalePages({ root: '/nonexistent/', read: readRepoFile })).toEqual(
      REFERENCE_PAGES.map((p) => p.path),
    );
  });
});

describe('Terraform variables page', () => {
  it('lists every variable declared in terraform/variables.tf', () => {
    const declared = [...readRepoFile('terraform/variables.tf').matchAll(/^variable "([^"]+)"/gm)];
    const page = readRepoFile('docs/reference/terraform-variables.md');
    expect(declared.length).toBeGreaterThan(0);
    expect(tableRows(page).map((row) => row.split('`')[1])).toEqual(declared.map((m) => m[1]));
  });

  it('keeps every row of the committed table to four cells', () => {
    for (const row of tableRows(readRepoFile('docs/reference/terraform-variables.md'))) {
      expect(cellCount(row), row.slice(0, 80)).toBe(4);
    }
  });

  it('never shows the default of a sensitive variable', () => {
    const src = `
variable "token" {
  description = "A secret"
  type        = string
  default     = "hunter2"
  sensitive   = true
}

variable "map_secret" {
  description = "A secret map"
  type        = map(string)
  default = {
    password = "hunter3"
  }
  sensitive = true
}
`;
    const page = renderTerraformVariables(src, origin);
    expect(page).not.toContain('hunter');
    expect(page).toContain('Not shown (sensitive)');
    for (const variable of parseTerraformVariables(readRepoFile('terraform/variables.tf'))) {
      if (!variable.sensitive) continue;
      const row = tableRows(readRepoFile('docs/reference/terraform-variables.md')).find((r) =>
        r.startsWith(`| \`${variable.name}\``),
      );
      expect(row).toContain('Not shown (sensitive)');
    }
  });

  it('escapes pipes, newlines and markup so the table stays valid', () => {
    const src = `
variable "mode" {
  description = "One of a | b or c\\nsecond line with <tag>, *star*, [ABC-12] and \`tick\`"
  type        = string
  default     = "a|b"
}
`;
    const [row] = tableRows(renderTerraformVariables(src, origin));
    expect(cellCount(row)).toBe(4);
    expect(row).not.toContain('\n');
    expect(row).toContain('a \\| b or c second line');
    expect(row).toContain('&lt;tag&gt;');
    expect(row).toContain('\\*star\\*');
    expect(row).toContain('\\[ABC-12\\]');
    expect(row).toContain('<code>"a&#124;b"</code>');
  });

  it('treats any sensitive attribute other than false as sensitive', () => {
    for (const value of ['"true"', '(true)', 'var.hide']) {
      const src = `variable "t" {\n  description = "d"\n  default = "hunter2"\n  sensitive = ${value}\n}\n`;
      expect(renderTerraformVariables(src, origin), value).not.toContain('hunter2');
    }
    const open =
      'variable "t" {\n  description = "d"\n  default = "shown"\n  sensitive = false\n}\n';
    expect(renderTerraformVariables(open, origin)).toContain('"shown"');
  });

  it('keeps optional() defaults out of the shape of a sensitive variable', () => {
    const type =
      'map(object({\n    a = optional(string, "hunter2")\n    b = optional(list(string), ["x", "y"])\n  }))';
    const secret = `variable "s" {\n  description = "d"\n  type = ${type}\n  sensitive = true\n}\n`;
    const page = renderTerraformVariables(secret, origin);
    expect(page).not.toContain('hunter2');
    expect(page).toContain('a = optional(string)');
    expect(page).toContain('b = optional(list(string))');
    const open = renderTerraformVariables(secret.replace('sensitive = true', ''), origin);
    expect(open).toContain('optional(string, "hunter2")');
  });

  it('keeps optional() defaults out of the type column of a sensitive variable', () => {
    const types = [
      'object({ a = optional(string, "hunter2") })',
      'list(\n    optional(string, "hunter2")\n  )',
      'list(optional (string,\n "hunter2"))',
      'map(object({\n    a = optional(string, "hunter2")\n  }))',
    ];
    for (const type of types) {
      const src = `variable "s" {\n  description = "d"\n  type = ${type}\n  sensitive = true\n}\n`;
      expect(renderTerraformVariables(src, origin), type).not.toContain('hunter2');
    }
    const open =
      'variable "s" {\n  description = "d"\n  type = list(optional(string, "shown"))\n}\n';
    expect(renderTerraformVariables(open, origin)).toContain('optional(string, "shown")');
  });

  it('fails when a variable sets an attribute twice', () => {
    const src = 'variable "s" {\n  description = "d"\n  sensitive = true\n  sensitive = false\n}\n';
    expect(() => parseTerraformVariables(src)).toThrow(/"s" sets sensitive more than once/);
  });

  it('fails when the source declares no variables', () => {
    for (const src of ['', '# only a comment\n', 'locals {\n  a = 1\n}\n']) {
      expect(() => renderTerraformVariables(src, origin)).toThrow(/declares no variables/);
    }
  });

  it('says what to write instead when it cannot read a description', () => {
    const heredoc = 'variable "a" {\n  description = <<EOT\ntext\nEOT\n}\n';
    expect(() => parseTerraformVariables(heredoc)).toThrow(/use a single-line quoted string/);
    const template = 'variable "a" {\n  description = "uses ${var.b}"\n}\n';
    expect(() => parseTerraformVariables(template)).toThrow(
      /write a plain single-line quoted string/,
    );
  });

  it('keeps nested optional() defaults of a sensitive variable off the page', () => {
    const type = 'optional(object({b = optional(number, 42)}), {k = "s3cr3t"})';
    const src = `variable "n" {\n  description = "d"\n  type = map(${type})\n  sensitive = true\n}\n`;
    const page = renderTerraformVariables(src, origin);
    expect(page).not.toContain('s3cr3t');
    expect(page).not.toContain('42');
    expect(page).toContain('optional(object({b = optional(number)}))');
    const single = `variable "n" {\n  description = "d"\n  type = ${type}\n  sensitive = true\n}\n`;
    expect(renderTerraformVariables(single, origin)).not.toMatch(/s3cr3t|42/);
  });

  it('fails for a description that is not a single string literal', () => {
    const src = 'variable "a" {\n  description = "a" + "b"\n}\n';
    expect(() => parseTerraformVariables(src)).toThrow(/must be a quoted string/);
  });

  it('reads the same page from CRLF and LF sources and tells a shift from a heredoc', () => {
    const src =
      'variable "a" {\n  description = "d"\n  type = map(object({\n    x = string\n  }))\n  default = 1 << 2\n}\n';
    expect(renderTerraformVariables(src.replaceAll('\n', '\r\n'), origin)).toBe(
      renderTerraformVariables(src, origin),
    );
  });

  it('escapes backslashes, ampersands, underscores and backticks', () => {
    const src =
      'variable "a" {\n  description = "a\\\\b & c _x_ snake_case"\n  default = "tick`here"\n}\n';
    const [row] = tableRows(renderTerraformVariables(src, origin));
    expect(row).toContain('a\\\\b &amp; c \\_x\\_ snake_case');
    expect(row).toContain('``"tick`here"``');
  });

  it('fails for a variable without a description', () => {
    const src = 'variable "bare" {\n  type = string\n}\n';
    expect(() => renderTerraformVariables(src, origin)).toThrow(/"bare" has no description/);
    expect(() =>
      renderTerraformVariables('variable "blank" {\n  description = "  "\n}\n', origin),
    ).toThrow(/"blank" has an empty description/);
  });

  it('fails instead of guessing on syntax it cannot read faithfully', () => {
    const interpolated = 'variable "a" {\n  description = "uses ${var.b}"\n}\n';
    expect(() => parseTerraformVariables(interpolated)).toThrow(/template syntax/);
    const heredoc = 'variable "a" {\n  description = <<EOT\ntext\nEOT\n}\n';
    expect(() => parseTerraformVariables(heredoc)).toThrow(/heredocs/);
    const twice =
      'variable "a" {\n  description = "x"\n}\nvariable "a" {\n  description = "y"\n}\n';
    expect(() => parseTerraformVariables(twice)).toThrow(/duplicate variable "a"/);
  });

  it('reads comments, validation blocks, escapes and multi-line types', () => {
    const src = `
# a comment with variable "ignored" { description = "no" }
variable "shaped" {
  description = "Say \\"hi\\" and keep $\${literal}" // trailing comment
  type = map(object({
    name = string # inline
    tags = optional(list(string), ["a"])
  }))
  default  = {}
  nullable = false

  validation {
    condition     = alltrue([for k in keys(var.shaped) : can(regex("^[a-z}]+$", k))])
    error_message = "keys must be lower case }"
  }
}

variable "plain" {
  description = "Plain"
  default     = null # commented
}
`;
    const [shaped, plain] = parseTerraformVariables(src);
    expect(shaped.description).toBe('Say "hi" and keep ${literal}');
    expect(shaped.typeSummary).toBe('map(object({…}))');
    expect(shaped.typeBlock).toContain('tags = optional(list(string), ["a"])');
    expect(shaped.typeBlock).not.toContain('# inline');
    expect(shaped.defaultValue).toBe('{}');
    expect(plain).toMatchObject({ type: 'any', defaultValue: 'null', hasDefault: true });
    expect(parseTerraformVariables('variable "r" {\n  description = "d"\n}\n')[0].hasDefault).toBe(
      false,
    );
  });
});

describe('MCP tools page', () => {
  const mcpOrigin = { source: 'lambda/mcp-tools/gateway-tools.json', command: REGENERATE_COMMAND };
  const page = () => readRepoFile('docs/reference/mcp-tools.md');
  const tools = () => JSON.parse(readRepoFile('lambda/mcp-tools/gateway-tools.json'));

  it('has one section per tool in gateway-tools.json, in order', () => {
    const headings = [...page().matchAll(/^### (.+)$/gm)].map((m) => m[1]);
    expect(headings).toEqual(tools().map((tool) => tool.name));
    expect(headings.length).toBeGreaterThan(0);
  });

  it('lists every parameter, including those nested in arrays', () => {
    const create = tools().find((tool) => tool.name === 'create_artifact');
    const items = Object.keys(create.inputSchema.properties.links.items.properties);
    const text = page();
    for (const name of Object.keys(create.inputSchema.properties)) {
      expect(text).toContain(`| \`${name}\` |`);
    }
    for (const name of items) expect(text).toContain(`| \`links[].${name}\` |`);
    expect(text).toContain('| `artifactType` | string | Yes |');
    expect(text).toContain('| `title` | string | No |');
  });

  it('keeps every parameter row to three cells', () => {
    const rows = page()
      .split('\n')
      .filter((line) => line.startsWith('| `'));
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(cellCount(row), row).toBe(3);
  });

  it('renders a tool without arguments and escapes its description', () => {
    const json = JSON.stringify([
      {
        name: 'ping',
        description: 'Say a | b <now> *twice*\nplease',
        inputSchema: { type: 'object', properties: {} },
      },
    ]);
    const text = renderMcpTools(json, mcpOrigin);
    expect(text).toContain('This tool takes no arguments.');
    expect(text).toContain('Say a \\| b &lt;now&gt; \\*twice\\* please');
  });

  it('keeps a description from turning into a heading, list, rule or strikethrough', () => {
    const cases = {
      '# Title': '\\# Title',
      '- item': '\\- item',
      '+ item': '\\+ item',
      '1. item': '1\\. item',
      '--- rule': '\\--- rule',
      '~~gone~~': '\\~\\~gone\\~\\~',
    };
    for (const [description, expected] of Object.entries(cases)) {
      const json = JSON.stringify([{ name: 'x', description, inputSchema: { type: 'object' } }]);
      const blocks = renderMcpTools(json, mcpOrigin).split('\n\n');
      expect(blocks[blocks.indexOf('### x') + 1], description).toBe(expected);
    }
  });

  it('fails for a tool without a description or a repeated name', () => {
    const bare = JSON.stringify([{ name: 'x', inputSchema: { type: 'object' } }]);
    expect(() => renderMcpTools(bare, mcpOrigin)).toThrow(
      /gateway-tools\.json: tool "x" has no description/,
    );
    const tool = { name: 'x', description: 'd', inputSchema: { type: 'object' } };
    expect(() => renderMcpTools(JSON.stringify([tool, tool]), mcpOrigin)).toThrow(
      /duplicate tool "x"/,
    );
  });

  it('fails, naming the file and the tool, on a malformed definitions file', () => {
    const tool = { name: 'x', description: 'd', inputSchema: { type: 'object' } };
    const render = (value) =>
      renderMcpTools(typeof value === 'string' ? value : JSON.stringify(value), mcpOrigin);
    expect(() => render('{ not json')).toThrow(/gateway-tools\.json is not valid JSON/);
    expect(() => render({ tools: [tool] })).toThrow(/non-empty array/);
    expect(() => render([])).toThrow(/non-empty array/);
    expect(() => render([null])).toThrow(/tool #1 has no name/);
    expect(() => render([{ ...tool, name: '' }])).toThrow(/tool #1 has no name/);
    expect(() => render([tool, { ...tool, name: 'y', description: ' ' }])).toThrow(
      /tool "y" has no description/,
    );
    expect(() => render([{ ...tool, inputSchema: { type: 'string' } }])).toThrow(
      /tool "x" needs an inputSchema of type "object"/,
    );
    expect(() => render([{ name: 'z', description: 'd' }])).toThrow(
      /tool "z" needs an inputSchema/,
    );
  });

  it('fails on a property that is not an object or a required that is not an array', () => {
    const tool = (inputSchema) => [{ name: 'x', description: 'd', inputSchema }];
    const render = (inputSchema) => renderMcpTools(JSON.stringify(tool(inputSchema)), mcpOrigin);
    const object = { type: 'object' };
    expect(() => render({ ...object, properties: { a: 'string' } })).toThrow(
      /gateway-tools\.json: property "a" of the inputSchema of tool "x" must be an object/,
    );
    expect(() => render({ ...object, properties: { a: null } })).toThrow(
      /property "a".*must be an object/,
    );
    expect(() => render({ ...object, properties: [] })).toThrow(
      /"properties" that is not an object/,
    );
    expect(() => render({ ...object, required: 'id' })).toThrow(
      /inputSchema of tool "x" has "required" that is not an array of names/,
    );
    expect(() => render({ ...object, required: [1] })).toThrow(/"required" that is not an array/);
    const nested = { type: 'array', items: { type: 'object', required: 'id' } };
    expect(() => render({ ...object, properties: { list: nested } })).toThrow(
      /the items of property "list" of the inputSchema of tool "x" has "required"/,
    );
    expect(() =>
      render({ ...object, properties: { list: { type: 'array', items: 'x' } } }),
    ).toThrow(/property "list".*has "items" that is not an object/);
  });

  it('is stale when a tool is added without regenerating', () => {
    const read = (path) => {
      if (path !== 'lambda/mcp-tools/gateway-tools.json') return readRepoFile(path);
      const added = { name: 'new_tool', description: 'Added', inputSchema: { type: 'object' } };
      return JSON.stringify([...tools(), added]);
    };
    expect(stalePages({ read })).toEqual(['docs/reference/mcp-tools.md']);
  });
});
