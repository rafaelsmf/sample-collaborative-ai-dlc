import { afterAll, describe, expect, it, vi } from 'vitest';

vi.mock('../clients.js', () => ({ ddb: {}, openGraph: async () => ({}) }));

const ENV_NAME = 'MCP_GATEWAY_LAMBDA_TARGETS';
const previous = process.env[ENV_NAME];
process.env[ENV_NAME] = 'codekb';
const { handler } = await import('../index.js');

afterAll(() => {
  if (previous === undefined) delete process.env[ENV_NAME];
  else process.env[ENV_NAME] = previous;
});

describe('MCP gateway interceptor handler', () => {
  it('reads the Lambda target list Terraform writes and restores those results', async () => {
    const result = { content: [{ type: 'text', text: 'Space not found' }], isError: true };
    const output = await handler(
      {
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
          gatewayResponse: {
            statusCode: 200,
            body: {
              jsonrpc: '2.0',
              id: 7,
              result: { content: [{ type: 'text', text: JSON.stringify(result) }] },
            },
          },
        },
      },
      { awsRequestId: 'req-1' },
    );
    expect(output.mcp.transformedGatewayResponse.body.result).toEqual(result);
  });
});
