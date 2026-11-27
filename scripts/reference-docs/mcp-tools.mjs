// Renders the MCP tools reference from the Gateway tool definitions
// (lambda/mcp-tools/gateway-tools.json), the schema registered on the Gateway
// target. That file is itself checked against the tool code by
// lambda/mcp-tools/test/tool-definitions.test.js, so this page follows it.

import { GENERATED_MARKER, codeSpan, escapeParagraph } from './markdown.mjs';

const typeLabel = (schema) => {
  const type = schema.type ?? 'any';
  return type === 'array' ? `array of ${schema.items?.type ?? 'any'}` : type;
};

// One row per parameter. Object properties and the properties of array items
// are listed under a dotted name: `links[].toId`.
const parameterRows = (schema, prefix, required) => {
  const rows = [];
  for (const [name, property] of Object.entries(schema.properties ?? {})) {
    const path = `${prefix}${name}`;
    rows.push({ path, type: typeLabel(property), required: required.includes(name) });
    if (property.type === 'object') {
      rows.push(...parameterRows(property, `${path}.`, property.required ?? []));
    } else if (property.type === 'array' && property.items?.type === 'object') {
      rows.push(...parameterRows(property.items, `${path}[].`, property.items.required ?? []));
    }
  }
  return rows;
};

const renderTool = (tool) => {
  const rows = parameterRows(tool.inputSchema, '', tool.inputSchema.required ?? []);
  const table = rows.length
    ? [
        '| Parameter | Type | Required |',
        '| --- | --- | --- |',
        ...rows.map(
          (row) => `| ${codeSpan(row.path)} | ${row.type} | ${row.required ? 'Yes' : 'No'} |`,
        ),
      ].join('\n')
    : 'This tool takes no arguments.';
  return [`### ${tool.name}`, escapeParagraph(tool.description), table].join('\n\n');
};

const isText = (value) => typeof value === 'string' && value.trim() !== '';

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

// Checks the parts of a schema the page reads: every property and `items` is an
// object, `properties` is a map and `required` an array of names.
const checkSchema = (schema, where, fail) => {
  if (schema.properties !== undefined && !isObject(schema.properties)) {
    fail(`${where} has "properties" that is not an object`);
  }
  if (
    schema.required !== undefined &&
    !(Array.isArray(schema.required) && schema.required.every(isText))
  ) {
    fail(`${where} has "required" that is not an array of names`);
  }
  for (const [name, property] of Object.entries(schema.properties ?? {})) {
    if (!isObject(property)) fail(`property "${name}" of ${where} must be an object`);
    checkSchema(property, `property "${name}" of ${where}`, fail);
  }
  if (schema.items !== undefined) {
    if (!isObject(schema.items)) fail(`${where} has "items" that is not an object`);
    checkSchema(schema.items, `the items of ${where}`, fail);
  }
};

// Fails, naming the file and the tool, on anything the page cannot show faithfully.
const parseTools = (json, source) => {
  let tools;
  try {
    tools = JSON.parse(json);
  } catch (error) {
    throw new Error(`mcp tools: ${source} is not valid JSON: ${error.message}`, { cause: error });
  }
  if (!Array.isArray(tools) || !tools.length) {
    throw new Error(`mcp tools: ${source} must be a non-empty array of tool definitions`);
  }
  tools.forEach((tool, index) => {
    const label = isText(tool?.name) ? `tool "${tool.name}"` : `tool #${index + 1}`;
    if (!isText(tool?.name)) throw new Error(`mcp tools: ${source}: ${label} has no name`);
    if (!isText(tool.description)) {
      throw new Error(`mcp tools: ${source}: ${label} has no description`);
    }
    const schema = tool.inputSchema;
    if (schema?.type !== 'object') {
      throw new Error(`mcp tools: ${source}: ${label} needs an inputSchema of type "object"`);
    }
    checkSchema(schema, `the inputSchema of ${label}`, (message) => {
      throw new Error(`mcp tools: ${source}: ${message}`);
    });
  });
  const names = tools.map((tool) => tool.name);
  const duplicate = names.find((name, index) => names.indexOf(name) !== index);
  if (duplicate) throw new Error(`mcp tools: ${source}: duplicate tool "${duplicate}"`);
  return tools;
};

/**
 * Markdown page for the Gateway tool definitions.
 *
 * @param {string} json contents of `lambda/mcp-tools/gateway-tools.json`
 * @param {{ source: string, command: string }} origin file path and regenerate command
 */
export const renderMcpTools = (json, { source, command }) => {
  const tools = parseTools(json, source);
  return [
    GENERATED_MARKER(source, command),
    '# MCP tools',
    `!!! note "Generated page"\n    This page is generated from \`${source}\`. Do not edit it by hand: change the tool definition and run \`${command}\`.`,
    `With \`enable_mcp_gateway = true\`, the built-in AI-DLC tools are served through the AgentCore Gateway. This is the schema of the ${tools.length} tools registered on the Gateway target. It lists every optional argument any release may send, so a session can see fewer arguments, and fewer tools, than listed here: the runtime proxy offers each session the subset its role and stage allow. The Gateway schema describes names, types and required arguments; the tools re-check every call against the full rules.`,
    '## Tools',
    ...tools.map(renderTool),
  ]
    .join('\n\n')
    .concat('\n');
};
