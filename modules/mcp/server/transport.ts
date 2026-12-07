import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { type Context } from 'hono';
import { db } from '../../../platform/db';
import { auditLog } from '../../../platform/db/schema';
import { ApiProblem, failure, type HttpEnv } from '../../../platform/http/router';
import { allowed, type Agent } from '../../access-tokens';
import { CommerceError } from '../../orders';
import { refreshPublicPages } from '../../courses';
import { operations, byName, type Operation } from './operations';

export const apiPrefix = '/api/v1/';
export function agentPath(method: string, path: string) {
  if (path === '/api/mcp') return method === 'POST' || method === 'GET';
  return (
    method === 'POST' && path.startsWith(apiPrefix) && byName.has(path.slice(apiPrefix.length))
  );
}
/** Agent calls that may carry a cover picture get the course editor's upload size limit. */
export function agentUpload(method: string, path: string) {
  return method === 'POST' && (path === '/api/mcp' || path === apiPrefix + 'set_course_cover');
}
function log(agent: Agent, action: string, subject: string) {
  return db()
    .insert(auditLog)
    .values({
      actorId: agent.ownerId,
      action,
      subject: agent.tokenId + ' ' + agent.name + ' / ' + subject,
    });
}
function publicError(e: unknown) {
  if (e instanceof ApiProblem || e instanceof CommerceError) return e;
  if (e instanceof HTTPException)
    return { status: e.status, code: /^[a-z_]+$/.test(e.message) ? e.message : 'invalid_request' };
  return { status: 500 as const, code: 'internal_error' };
}
async function execute(
  op: Operation | undefined,
  args: unknown,
  agent: Agent,
  channel: 'api' | 'mcp',
) {
  const subject = op?.name ?? 'unknown_tool';
  await log(agent, channel + '.call', subject);
  try {
    if (!op) throw new ApiProblem(404, 'unknown_tool');
    if (!allowed(agent, op.permission)) throw new ApiProblem(403, 'forbidden');
    if (
      op.destructive &&
      !(args && typeof args === 'object' && 'confirm' in args && args.confirm === true)
    )
      throw new ApiProblem(400, 'confirmation_required');
    const result = await op.run(args, agent);
    await log(agent, channel + '.success', subject);
    // Like the course editor, a change drops cached copies of the public pages at once.
    if (op.permission !== 'read') refreshPublicPages();
    return result;
  } catch (e) {
    await log(agent, channel + '.error', subject + ' ' + publicError(e).code);
    throw e;
  }
}
export async function rest(c: Context<HttpEnv>, agent: Agent) {
  try {
    const result = await execute(
      byName.get(c.req.path.slice(apiPrefix.length)),
      await c.req.json().catch(() => null),
      agent,
      'api',
    );
    return c.json(result as object);
  } catch (e) {
    const { status, code } = publicError(e);
    return failure(c, status, code);
  }
}
const rpc = z.object({
  jsonrpc: z.literal('2.0'),
  id: z.union([z.string(), z.number().int()]).optional(),
  method: z.string(),
  params: z.record(z.string(), z.unknown()).optional(),
});
const version = '2025-06-18';
export async function mcp(c: Context<HttpEnv>, agent: Agent) {
  if (c.req.method === 'GET') {
    c.header('allow', 'POST');
    return c.body(null, 405);
  }
  const parsed = rpc.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    await log(agent, 'mcp.error', 'invalid_request');
    return c.json(
      { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid request' } },
      400,
    );
  }
  const { id, method, params } = parsed.data;
  const envelope = { jsonrpc: '2.0' as const, id };
  const supported = ['initialize', 'notifications/initialized', 'ping', 'tools/list', 'tools/call'];
  if (method !== 'tools/call' || id === undefined)
    await log(agent, 'mcp.request', supported.includes(method) ? method : 'unknown_method');
  if (id === undefined) return c.body(null, 202);
  if (method === 'initialize')
    return c.json({
      ...envelope,
      result: {
        protocolVersion: version,
        capabilities: { tools: {} },
        serverInfo: { name: 'courses', version: '1.0.0' },
      },
    });
  const requested = c.req.header('MCP-Protocol-Version');
  if (requested && requested !== version)
    return c.json(
      { ...envelope, error: { code: -32600, message: 'Unsupported protocol version' } },
      400,
    );
  if (method === 'ping') return c.json({ ...envelope, result: {} });
  if (method === 'tools/list')
    return c.json({
      ...envelope,
      result: {
        tools: operations
          .filter((op) => allowed(agent, op.permission))
          .map((op) => ({
            name: op.name,
            description: op.description,
            inputSchema: op.schema,
            annotations: {
              destructiveHint: op.destructive,
              readOnlyHint: op.permission === 'read',
            },
          })),
      },
    });
  if (method !== 'tools/call')
    return c.json({ ...envelope, error: { code: -32601, message: 'Method not found' } });
  const op = byName.get(typeof params?.name === 'string' ? params.name : '');
  try {
    const value = await execute(op, params?.arguments ?? {}, agent, 'mcp');
    return c.json({
      ...envelope,
      result: { content: [{ type: 'text', text: JSON.stringify(value) }] },
    });
  } catch (e) {
    return c.json({
      ...envelope,
      result: { isError: true, content: [{ type: 'text', text: publicError(e).code }] },
    });
  }
}
export function description() {
  return {
    openapi: '3.1.0',
    info: { title: 'School agent API', version: '1.0.0' },
    components: { securitySchemes: { accessToken: { type: 'http', scheme: 'bearer' } } },
    paths: Object.fromEntries(
      operations.map((op) => [
        apiPrefix + op.name,
        {
          post: {
            operationId: op.name,
            description: op.description,
            'x-token-permission': op.permission,
            security: [{ accessToken: [] }],
            requestBody: { required: true, content: { 'application/json': { schema: op.schema } } },
            responses: {
              200: {
                description: 'Operation result',
                content: { 'application/json': { schema: op.outputSchema } },
              },
              400: { description: 'Invalid input or confirmation required' },
              401: { description: 'Invalid access token' },
              403: { description: 'Missing permission' },
              404: { description: 'Unknown course or record' },
              409: { description: 'Concurrent edit or state conflict' },
              413: { description: 'Request or uploaded file too large' },
              429: { description: 'Rate limit reached' },
            },
          },
        },
      ]),
    ),
  };
}
