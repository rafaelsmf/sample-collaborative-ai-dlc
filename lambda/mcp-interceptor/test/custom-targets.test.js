import { describe, expect, it, vi } from 'vitest';
import { generateKeyPairSync, sign as cryptoSign } from 'node:crypto';
import {
  gatewayPolicyDigest,
  issueGatewayGrant,
  verifyGatewayGrant,
} from '../../shared/gateway-grant.js';
import { encodeGatewaySession } from '../../shared/mcp/gateway-session.js';
import { createGatewayAuthorizer } from '../../shared/mcp/gateway-authorization.js';
import {
  CUSTOMER_CALLER_HEADER,
  NO_CUSTOMER_CALLER,
  GatewayCustomTargetsError,
  parseCustomTargets,
  parseLambdaTargets,
} from '../../shared/mcp/gateway-custom-targets.js';
import { createGatewayInterceptor } from '../interceptor.js';

const NOW = Date.parse('2026-10-16T12:00:00.000Z');
const KID = 'kid-1';
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });

const grantFor = (scope) =>
  issueGatewayGrant(scope, {
    keyId: KID,
    sign: async (m) => cryptoSign('sha256', m, privateKey),
    now: () => NOW,
    randomId: () => 'grant-1',
  });

const POLICY = { summaryConfirmation: 'required', learnings: 'off' };
const stage = {
  mode: 'stage',
  projectId: 'p-1',
  intentId: 'i-1',
  executionId: 'e-1',
  stageId: 'requirements-analysis',
  stageCallbackId: 'cb-1',
  orchestratorRunId: 'run-1',
  policyDigest: gatewayPolicyDigest(POLICY),
};
const authorSession = {
  role: 'author',
  stageInstanceId: 'si-1',
  stageAttempt: 0,
  checkpointOwner: true,
  canAsk: true,
  agentRef: 'agent-1',
  policy: POLICY,
};

const REGISTRY = JSON.stringify({
  confluence: { projectIds: ['p-1'], stageIds: ['requirements-analysis'], tools: ['search'] },
  jira: { projectIds: ['p-1', 'p-2'], stageIds: null, tools: null },
  other: { projectIds: ['p-2'], stageIds: null, tools: null },
  codekb: { projectIds: ['p-1'], stageIds: null, tools: null },
});

const setup = ({
  stageState = 'RUNNING',
  registry = REGISTRY,
  customTargets,
  lambdaTargets = 'codekb',
} = {}) => {
  const store = {
    getExecution: vi.fn(async () => ({
      executionId: 'e-1',
      projectId: 'p-1',
      intentId: 'i-1',
      status: 'RUNNING',
      orchestratorRunId: 'run-1',
    })),
    getStage: vi.fn(async () => ({
      executionId: 'e-1',
      stageInstanceId: 'si-1',
      stageId: 'requirements-analysis',
      unitSlug: null,
      sectionIndex: null,
      state: stageState,
      stageCallbackId: 'cb-1',
      orchestratorRunId: 'run-1',
    })),
  };
  const chain = { has: () => chain, hasNext: async () => true };
  const audit = vi.fn();
  const handler = createGatewayInterceptor({
    authorizer: createGatewayAuthorizer({
      verifyGrant: (token) =>
        verifyGatewayGrant(token, {
          publicKeyFor: async (kid) => (kid === KID ? publicKey : null),
          now: () => NOW + 1000,
        }),
      createStore: () => store,
      openGraph: async () => ({ V: () => chain }),
      closeGraphSource: async () => {},
      processTable: 'proc',
      customTargets: customTargets ?? (() => parseCustomTargets(registry)),
    }),
    lambdaTargets:
      typeof lambdaTargets === 'function' ? lambdaTargets : () => parseLambdaTargets(lambdaTargets),
    audit,
  });
  return { handler, audit, store };
};

const headersFor = async (scope = stage, session = authorSession) => ({
  'x-aidlc-grant': await grantFor(scope),
  'x-aidlc-session': encodeGatewaySession(session),
});

const requestEvent = (body, headers) => ({
  interceptorInputVersion: '1.0',
  mcp: { gatewayRequest: { path: '/mcp', httpMethod: 'POST', headers, body } },
});
const responseEvent = (body, headers, gatewayResponse) => ({
  interceptorInputVersion: '1.0',
  mcp: { gatewayRequest: { headers, body }, gatewayResponse },
});
const callBody = (name, id = 7) => ({
  jsonrpc: '2.0',
  id,
  method: 'tools/call',
  params: { name, arguments: { query: 'design' } },
});
const denialOf = (output) => output.mcp.transformedGatewayResponse?.body?.error?.message;
const decodeCaller = (value) => JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));

describe('MCP gateway interceptor — customer MCP targets', () => {
  it('forwards an allowed call with only the grant-derived caller header', async () => {
    const { handler, audit } = setup();
    const body = callBody('confluence___search');
    const headers = {
      ...(await headersFor()),
      Authorization: 'Bearer forged',
      'X-Amz-Security-Token': 'token',
      [CUSTOMER_CALLER_HEADER]: 'forged',
      'x-aidlc-context': 'forged',
    };
    const output = await handler(requestEvent(body, headers), { awsRequestId: 'req-1' });

    const forwarded = output.mcp.transformedGatewayRequest;
    expect(forwarded.body).toBe(body);
    expect(Object.keys(forwarded.headers)).toEqual([CUSTOMER_CALLER_HEADER]);
    expect(Object.keys(forwarded.headers).map((h) => h.toLowerCase())).not.toContain(
      'authorization',
    );
    expect(decodeCaller(forwarded.headers[CUSTOMER_CALLER_HEADER])).toEqual({
      v: 1,
      projectId: 'p-1',
      intentId: 'i-1',
      executionId: 'e-1',
      stageId: 'requirements-analysis',
      unitSlug: null,
      sectionIndex: null,
      grantId: 'grant-1',
      expiresAt: expect.any(Number),
    });
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ decision: 'allow', target: 'confluence', grantId: 'grant-1' }),
    );
  });

  it('exports no runtime-asserted field: persona, role, agentRef and policy stay out', async () => {
    const { handler } = setup();
    const output = await handler(
      requestEvent(
        callBody('jira___create_issue'),
        await headersFor(stage, { ...authorSession, role: 'reviewer', reviewerAgent: 'x' }),
      ),
    );
    const caller = decodeCaller(
      output.mcp.transformedGatewayRequest.headers[CUSTOMER_CALLER_HEADER],
    );
    expect(Object.keys(caller).toSorted()).toEqual(
      [
        'v',
        'projectId',
        'intentId',
        'executionId',
        'stageId',
        'unitSlug',
        'sectionIndex',
        'grantId',
        'expiresAt',
      ].toSorted(),
    );
  });

  it('carries the lane of a unit grant', async () => {
    const { handler, store } = setup();
    store.getStage.mockResolvedValue({
      executionId: 'e-1',
      stageInstanceId: 'si-1',
      stageId: 'requirements-analysis',
      unitSlug: 'api',
      sectionIndex: 0,
      state: 'RUNNING',
      stageCallbackId: 'cb-1',
      orchestratorRunId: 'run-1',
    });
    const output = await handler(
      requestEvent(
        callBody('jira___get_issue'),
        await headersFor({ ...stage, unitSlug: 'api', sectionIndex: 0 }),
      ),
    );
    expect(
      decodeCaller(output.mcp.transformedGatewayRequest.headers[CUSTOMER_CALLER_HEADER]),
    ).toMatchObject({ unitSlug: 'api', sectionIndex: 0 });
  });

  it.each([
    ['an unknown target', 'wiki___search', stage, authorSession, 'unknown_target'],
    [
      'a target of another space',
      'other___search',
      stage,
      authorSession,
      'tool_not_allowed_for_target',
    ],
    [
      'a stage the rule does not list',
      'confluence___search',
      { ...stage, stageId: 'code-generation' },
      authorSession,
      'tool_not_allowed_for_target',
    ],
    [
      'a tool the rule does not list',
      'confluence___delete_page',
      stage,
      authorSession,
      'tool_not_allowed_for_target',
    ],
    [
      'a nested separator in the tool',
      'jira___a___b',
      stage,
      authorSession,
      'tool_not_allowed_for_target',
    ],
    [
      'a persona claiming another identity',
      'confluence___delete_page',
      stage,
      { ...authorSession, role: 'reader', agentRef: 'platform-admin', reviewerAgent: 'admin' },
      'tool_not_allowed_for_target',
    ],
  ])('denies %s', async (_label, tool, scope, session, reason) => {
    const { handler } = setup();
    const output = await handler(requestEvent(callBody(tool), await headersFor(scope, session)));
    expect(output.mcp.transformedGatewayRequest).toBeUndefined();
    expect(denialOf(output)).toBe(reason);
  });

  it.each([
    [
      'a discussion grant',
      { mode: 'discussion', projectId: 'p-1', intentId: 'i-1', executionId: 'i-1' },
      { role: 'reader' },
      'mode_not_allowed_for_target',
    ],
    [
      'a conflict grant',
      {
        mode: 'conflict',
        projectId: 'p-1',
        intentId: 'i-1',
        executionId: 'e-1',
        unitSlug: 'api',
        sectionIndex: 1,
      },
      { role: 'reviewer' },
      'mode_not_allowed_for_target',
    ],
    [
      'an execution grant',
      { mode: 'execution', projectId: 'p-1', intentId: 'i-1', executionId: 'e-1' },
      authorSession,
      'mode_not_allowed',
    ],
  ])('denies %s even for a tool the rule allows', async (_label, scope, session, reason) => {
    const { handler } = setup();
    const output = await handler(
      requestEvent(callBody('jira___get_issue'), await headersFor(scope, session)),
    );
    expect(denialOf(output)).toBe(reason);
  });

  it('denies a customer call once the stage is no longer active', async () => {
    const { handler } = setup({ stageState: 'SUCCEEDED' });
    const output = await handler(requestEvent(callBody('jira___get_issue'), await headersFor()));
    expect(denialOf(output)).toBe('scope_not_active');
  });

  it('denies a forged caller header without a grant', async () => {
    const { handler } = setup();
    const output = await handler(
      requestEvent(callBody('jira___get_issue'), {
        [CUSTOMER_CALLER_HEADER]: Buffer.from(JSON.stringify({ v: 1, projectId: 'p-1' })).toString(
          'base64url',
        ),
      }),
    );
    expect(denialOf(output)).toBe('missing_grant');
  });

  it('denies every request when the registry is malformed', async () => {
    const { handler, audit } = setup({ registry: '{"aidlc":{}}' });
    for (const body of [callBody('aidlc___get_artifact'), callBody('jira___get_issue')]) {
      expect(denialOf(await handler(requestEvent(body, await headersFor())))).toBe(
        'authorization_error',
      );
    }
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ decision: 'deny', error: 'GatewayCustomTargetsError' }),
    );
  });

  it('keeps the built-in context for aidlc calls when customer targets exist', async () => {
    const { handler } = setup();
    const output = await handler(
      requestEvent(callBody('aidlc___get_artifact'), await headersFor()),
    );
    expect(Object.keys(output.mcp.transformedGatewayRequest.headers).toSorted()).toEqual([
      CUSTOMER_CALLER_HEADER,
      'x-aidlc-context',
      'x-aidlc-context-policy',
    ]);
  });

  // Whatever method the Gateway forwards to a customer target, the caller
  // header it carries is one the interceptor set.
  const SESSION_BODIES = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} },
    { jsonrpc: '2.0', id: 2, method: 'ping' },
    { jsonrpc: '2.0', id: 3, method: 'tools/list' },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    callBody('aidlc___get_artifact'),
  ];
  const FORGED = Buffer.from(
    JSON.stringify({ v: 1, projectId: 'p-2', intentId: 'i-x', executionId: 'e-x' }),
  ).toString('base64url');

  it('overwrites the caller header with the fixed no-caller value on every other method', async () => {
    const { handler } = setup();
    expect(decodeCaller(NO_CUSTOMER_CALLER)).toEqual({ v: 1, none: true });
    const forged = {
      ...(await headersFor()),
      [CUSTOMER_CALLER_HEADER]: FORGED,
      'X-Aidlc-Caller': FORGED,
    };
    for (const body of SESSION_BODIES) {
      const { headers } = (await handler(requestEvent(body, forged))).mcp.transformedGatewayRequest;
      expect(headers[CUSTOMER_CALLER_HEADER], body.method).toBe(NO_CUSTOMER_CALLER);
      expect(
        Object.keys(headers).filter((h) => h.toLowerCase() === CUSTOMER_CALLER_HEADER),
      ).toEqual([CUSTOMER_CALLER_HEADER]);
      expect(JSON.stringify(headers)).not.toContain(FORGED);
    }
  });

  it('sets the no-caller value for discussion sessions too', async () => {
    const { handler } = setup();
    const output = await handler(
      requestEvent(
        { jsonrpc: '2.0', id: 3, method: 'tools/list' },
        await headersFor(
          { mode: 'discussion', projectId: 'p-1', intentId: 'i-1', executionId: 'i-1' },
          { role: 'reader' },
        ),
      ),
    );
    expect(output.mcp.transformedGatewayRequest.headers[CUSTOMER_CALLER_HEADER]).toBe(
      NO_CUSTOMER_CALLER,
    );
  });

  it('adds no caller header without customer targets', async () => {
    const { handler } = setup({ registry: '' });
    for (const body of SESSION_BODIES) {
      const { headers } = (await handler(requestEvent(body, await headersFor()))).mcp
        .transformedGatewayRequest;
      expect(Object.keys(headers).toSorted(), body.method).toEqual([
        'x-aidlc-context',
        'x-aidlc-context-policy',
      ]);
    }
  });
});

describe('MCP gateway interceptor — customer tools/list', () => {
  const listed = (names, extra = {}) => ({
    statusCode: 200,
    body: {
      jsonrpc: '2.0',
      id: 3,
      result: { tools: names.map((name) => ({ name, inputSchema: {} })), ...extra },
    },
  });
  const ALL = [
    'aidlc___get_artifact',
    'confluence___search',
    'confluence___delete_page',
    'jira___get_issue',
    'other___search',
    'wiki___search',
  ];

  it('lists exactly the customer tools tools/call would allow, keeping each page cursor', async () => {
    const { handler } = setup();
    const headers = await headersFor();
    const page = async (names, extra) =>
      (
        await handler(
          responseEvent(
            { jsonrpc: '2.0', id: 3, method: 'tools/list' },
            headers,
            listed(names, extra),
          ),
        )
      ).mcp.transformedGatewayResponse;

    const first = await page(ALL.slice(0, 3), { nextCursor: 'c-2' });
    const last = await page(ALL.slice(3));
    expect(first.body.result).toEqual({
      tools: [
        { name: 'aidlc___get_artifact', inputSchema: {} },
        { name: 'confluence___search', inputSchema: {} },
      ],
      nextCursor: 'c-2',
    });
    expect(last.body.result).toEqual({ tools: [{ name: 'jira___get_issue', inputSchema: {} }] });

    for (const name of ALL) {
      const output = await handler(requestEvent(callBody(name), headers));
      const allowed = output.mcp.transformedGatewayRequest !== undefined;
      expect(allowed).toBe(
        [...first.body.result.tools, ...last.body.result.tools].some((t) => t.name === name),
      );
    }
  });

  it('hides every customer tool from a discussion session', async () => {
    const { handler } = setup();
    const output = await handler(
      responseEvent(
        { jsonrpc: '2.0', id: 3, method: 'tools/list' },
        await headersFor(
          { mode: 'discussion', projectId: 'p-1', intentId: 'i-1', executionId: 'i-1' },
          { role: 'reader' },
        ),
        listed(ALL),
      ),
    );
    expect(output.mcp.transformedGatewayResponse.body.result.tools.map((t) => t.name)).toEqual([
      'aidlc___get_artifact',
    ]);
  });
});

describe('MCP gateway interceptor — customer Lambda target results', () => {
  // The Gateway serializes a Lambda target's return value into one text part.
  const wrapped = (envelope) => ({
    statusCode: 200,
    body: {
      jsonrpc: '2.0',
      id: 7,
      result: { content: [{ type: 'text', text: JSON.stringify(envelope) }] },
    },
  });
  const respond = async (handler, name, gatewayResponse) => {
    const output = await handler(
      responseEvent(callBody(name), await headersFor(), gatewayResponse),
      { awsRequestId: 'req-2' },
    );
    return output.mcp.transformedGatewayResponse;
  };

  it("restores a Lambda target's result whole: error flag, typed parts, structured content and metadata", async () => {
    const { handler, audit } = setup();
    const results = [
      { content: [{ type: 'text', text: 'Space not found' }], isError: true },
      {
        content: [
          { type: 'text', text: 'two hits' },
          { type: 'image', data: 'iVBORw0KGgo=', mimeType: 'image/png' },
          { type: 'audio', data: 'UklGRg==', mimeType: 'audio/wav' },
          { type: 'resource', resource: { uri: 'codekb://c/1', text: 'body' } },
          { type: 'resource_link', uri: 'codekb://c/2', name: 'component' },
        ],
      },
      {
        content: [{ type: 'text', text: 'Found one component' }],
        structuredContent: { components: ['space::stage-runner'] },
        _meta: { source: 'codekb' },
      },
    ];
    for (const result of results) {
      const got = await respond(handler, 'codekb___find_component', wrapped(result));
      expect(got).toEqual({ statusCode: 200, body: { jsonrpc: '2.0', id: 7, result } });
    }
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        phase: 'RESPONSE',
        decision: 'unwrap',
        target: 'codekb',
        unwrapped: true,
        tool: 'codekb___find_component',
      }),
    );
  });

  it('restores a result whose response body arrives as a JSON string', async () => {
    const { handler } = setup();
    const result = { content: [{ type: 'text', text: 'nope' }], isError: true };
    const response = wrapped(result);
    const got = await respond(handler, 'codekb___find_component', {
      ...response,
      body: JSON.stringify(response.body),
    });
    expect(got.body.result).toEqual(result);
  });

  it("returns a remote target's result as the server sent it, even when it looks wrapped", async () => {
    const { handler, audit } = setup();
    const response = wrapped({ content: [{ type: 'text', text: 'x' }], isError: true });
    expect(await respond(handler, 'jira___get_issue', response)).toEqual(response);
    expect(await respond(handler, 'aidlc___get_artifact', response)).toEqual(response);
    expect(audit).not.toHaveBeenCalled();
  });

  it('leaves a Lambda target result alone when its text is not an MCP tool result', async () => {
    const { handler, audit } = setup();
    const unchanged = [
      {
        statusCode: 200,
        body: {
          jsonrpc: '2.0',
          id: 7,
          result: { content: [{ type: 'text', text: '{"answer":42}' }] },
        },
      },
      {
        statusCode: 200,
        body: {
          jsonrpc: '2.0',
          id: 7,
          result: { content: [{ type: 'text', text: 'plain words' }] },
        },
      },
      wrapped({ content: [{ type: 'text', text: 'x' }], isError: 'yes' }),
      wrapped({ content: [{ text: 'no type' }] }),
      wrapped({ content: [], structuredContent: ['not', 'an', 'object'] }),
      wrapped({ isError: true }),
      wrapped({ content: 'text' }),
      wrapped({ content: [], _meta: 'not an object' }),
      wrapped({ content: [{ type: 'text' }] }),
      wrapped({ content: [{ type: 'image', data: 'x' }] }),
      wrapped({ content: [{ type: 'audio', mimeType: 'audio/wav' }] }),
      wrapped({ content: [{ type: 'resource', resource: { text: 'no uri' } }] }),
      wrapped({ content: [{ type: 'resource_link', uri: 'file:///a' }] }),
      wrapped({ content: [{ type: 'foo', text: 'x' }] }),
      wrapped({ content: [{ type: 'constructor', text: 'x' }] }),
      // Accepted by a shape check, refused by the proxy's MCP schema.
      wrapped({ content: [{ type: 'resource', resource: { uri: 'codekb://c/1' } }] }),
      wrapped({
        content: [{ type: 'image', data: 'data:image/png;base64,AAAA', mimeType: 'image/png' }],
      }),
      wrapped({ content: [{ type: 'text', text: 'x', annotations: { priority: 5 } }] }),
      wrapped({ content: [{ type: 'text', text: 'x', annotations: 'high' }] }),
      {
        statusCode: 200,
        body: {
          jsonrpc: '2.0',
          id: 7,
          result: {
            content: [
              { type: 'text', text: JSON.stringify({ content: [] }) },
              { type: 'text', text: 'second part' },
            ],
          },
        },
      },
    ];
    for (const response of unchanged) {
      expect(await respond(handler, 'codekb___find_component', response)).toEqual(response);
    }
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ decision: 'unwrap', target: 'codekb', unwrapped: false }),
    );
  });

  it('treats null optional fields as absent, so an error result stays an error', async () => {
    const { handler } = setup();
    const response = wrapped({
      content: [
        { type: 'text', text: 'Space not found', annotations: null, _meta: null },
        { type: 'text', text: 'hint', annotations: { audience: null, priority: 0.5 } },
        { type: 'resource', resource: { uri: 'codekb://c/1', text: 'body', mimeType: null } },
        { type: 'resource_link', uri: 'codekb://c/2', name: 'component', description: null },
      ],
      isError: true,
      structuredContent: null,
      _meta: null,
    });
    expect((await respond(handler, 'codekb___find_component', response)).body.result).toEqual({
      content: [
        { type: 'text', text: 'Space not found' },
        { type: 'text', text: 'hint', annotations: { priority: 0.5 } },
        { type: 'resource', resource: { uri: 'codekb://c/1', text: 'body' } },
        { type: 'resource_link', uri: 'codekb://c/2', name: 'component' },
      ],
      isError: true,
    });
  });

  it("keeps nulls inside structured content, which is the tool's own data", async () => {
    const { handler } = setup();
    const result = {
      content: [{ type: 'text', text: 'one match' }],
      structuredContent: { owner: null, components: ['space::stage-runner'] },
    };
    expect(
      (await respond(handler, 'codekb___find_component', wrapped(result))).body.result,
    ).toEqual(result);
  });

  it('restores a result with isError null as a success', async () => {
    const { handler } = setup();
    const response = wrapped({ content: [{ type: 'text', text: 'ok' }], isError: null });
    expect((await respond(handler, 'codekb___find_component', response)).body.result).toEqual({
      content: [{ type: 'text', text: 'ok' }],
    });
  });

  it('passes a REQUEST-time denial and a Gateway error through unchanged', async () => {
    const { handler } = setup();
    const denied = {
      statusCode: 200,
      body: { jsonrpc: '2.0', id: 7, error: { code: -32001, message: 'stage_not_active' } },
    };
    expect(await respond(handler, 'codekb___find_component', denied)).toEqual(denied);
  });

  it('touches no result without Lambda targets', async () => {
    const { handler } = setup({ lambdaTargets: '' });
    const response = wrapped({ content: [{ type: 'text', text: 'x' }], isError: true });
    expect(await respond(handler, 'codekb___find_component', response)).toEqual(response);
  });

  it('denies every call before any target runs when the Lambda target list is malformed', async () => {
    const { handler } = setup({
      lambdaTargets: () => {
        throw new GatewayCustomTargetsError('Custom MCP Lambda target list is invalid');
      },
    });
    const headers = await headersFor();
    for (const name of ['aidlc___get_artifact', 'jira___get_issue', 'codekb___find_component']) {
      const output = await handler(requestEvent(callBody(name), headers));
      expect(output.mcp.transformedGatewayRequest).toBeUndefined();
      expect(denialOf(output)).toBe('authorization_error');
    }
    const got = await respond(handler, 'codekb___find_component', wrapped({ content: [] }));
    expect(got.body.error.message).toBe('authorization_error');
  });

  it('keeps an error the Gateway flagged on the wrapped result', async () => {
    const { handler } = setup();
    const response = wrapped({ content: [{ type: 'text', text: 'partial' }] });
    response.body.result.isError = true;
    expect((await respond(handler, 'codekb___find_component', response)).body.result).toEqual({
      content: [{ type: 'text', text: 'partial' }],
      isError: true,
    });
  });

  it('unwraps one level only: a restored result keeps the text the function returned', async () => {
    const { handler } = setup();
    const result = {
      content: [
        { type: 'text', text: JSON.stringify({ content: [{ type: 'text', text: 'deep' }] }) },
      ],
    };
    expect(
      (await respond(handler, 'codekb___find_component', wrapped(result))).body.result,
    ).toEqual(result);
  });

  it('matches the Lambda target by exact name only', async () => {
    const { handler } = setup();
    const response = wrapped({ content: [{ type: 'text', text: 'x' }], isError: true });
    for (const name of ['codekb2___find_component', 'codekb', 'xcodekb___find_component']) {
      expect(await respond(handler, name, response)).toEqual(response);
    }
  });
});
