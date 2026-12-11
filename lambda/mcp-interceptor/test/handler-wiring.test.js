import { Logger } from '@aws-lambda-powertools/logger';
import { afterAll, describe, expect, it, vi } from 'vitest';

vi.mock('../clients.js', () => ({ ddb: {}, openGraph: async () => ({}) }));

// A deployment with a Lambda target named codekb. Earlier builds read this
// list and rewrote those results; the Gateway already returns the function's
// MCP tool result, so nothing may be rewritten or reported as a failure.
const ENV_NAME = 'MCP_GATEWAY_LAMBDA_TARGETS';
const previous = process.env[ENV_NAME];
process.env[ENV_NAME] = 'codekb';
const warn = vi.spyOn(Logger.prototype, 'warn');
const { handler } = await import('../index.js');

afterAll(() => {
  if (previous === undefined) delete process.env[ENV_NAME];
  else process.env[ENV_NAME] = previous;
  warn.mockRestore();
});

const callResponse = (result) => ({
  interceptorInputVersion: '1.0',
  mcp: {
    gatewayRequest: {
      headers: {},
      body: {
        jsonrpc: '2.0',
        id: 7,
        method: 'tools/call',
        params: { name: 'codekb___find_component', arguments: {} },
      },
    },
    gatewayResponse: { statusCode: 200, body: { jsonrpc: '2.0', id: 7, result } },
  },
});

describe('MCP gateway interceptor handler', () => {
  // Shapes seen from a deployed Gateway in front of a Node.js Lambda target.
  it.each([
    ['a text result', { content: [{ type: 'text', text: 'echo: hello' }], isError: false }],
    [
      'an error result',
      { content: [{ type: 'text', text: 'fail: always an error' }], isError: true },
    ],
    [
      'a structured result',
      {
        content: [{ type: 'text', text: '{"stageId":"intent-capture"}' }],
        structuredContent: { stageId: 'intent-capture' },
        isError: false,
      },
    ],
    [
      'a text part that is itself an MCP result',
      { content: [{ type: 'text', text: JSON.stringify({ content: [], isError: true }) }] },
    ],
  ])('returns %s of a Lambda target as the Gateway sent it', async (_name, result) => {
    warn.mockClear();
    const output = await handler(callResponse(result), { awsRequestId: 'req-1' });
    expect(output.mcp.transformedGatewayResponse.body.result).toEqual(result);
    expect(warn).not.toHaveBeenCalled();
  });
});
