import { authenticate } from '../../modules/access-tokens';
import { agentPath, agentUpload, rest, mcp, description } from '../../modules/mcp';
import { limitRequest, limitCounter } from '../auth/rate-limit';
import { adminRoutes } from './admin.gen';
import { HTTPException } from 'hono/http-exception';
import { bodyLimit } from 'hono/body-limit';
import { createRoute, z } from '@hono/zod-openapi';
import { schemaReady } from '../db/migrations';
import { handleAuth } from '../auth';
import { requireAdmin } from '../auth/guard';
import { clientAddress } from '../auth/client-address';
import { getSetting } from '../settings';
import { ApiProblem, failure, json, router } from './router';
import { bootstrap } from '../settings/bootstrap';
import { routes } from './routes.gen';
import { apiSecurityHeaders } from './security';
import { metrics, metricsAuthorized, recordServerError } from './monitoring';
const root = router().basePath('/api');
root.use('*', async (c, next) => {
  await next();
  // The raw variable: the liveness probe must answer even before the configuration is valid.
  for (const [name, value] of Object.entries(apiSecurityHeaders(process.env.APP_URL)))
    if (!c.res.headers.has(name)) c.header(name, value);
});
root.use('*', async (c, next) => {
  const requestId = crypto.randomUUID();
  c.set('requestId', requestId);
  c.header('x-request-id', requestId);
  c.header('cache-control', 'no-store');
  const origin = c.req.header('origin');
  if (
    !['GET', 'HEAD', 'OPTIONS'].includes(c.req.method) &&
    origin &&
    origin !== new URL(bootstrap().APP_URL).origin
  )
    return failure(c, 403, 'forbidden');
  await next();
  if (c.res.status >= 500 && c.req.path !== '/api/health/ready') void recordServerError(requestId);
  console.info(
    JSON.stringify({
      requestId,
      method: c.req.method,
      route: c.req.routePath,
      status: c.res.status,
    }),
  );
});
// Bound what one request can make the server buffer. The course editor's uploads carry
// their own 6 MiB limit (modules/courses/server/http.ts), and so do agent calls that can carry
// a cover picture; the webhook reads at most 1 MiB.
const limitBody = bodyLimit({
  maxSize: 1024 * 1024,
  onError: (c) => failure(c, 413, 'payload_too_large'),
});
const limitUpload = bodyLimit({
  maxSize: 6 * 1024 * 1024,
  onError: (c) => failure(c, 413, 'payload_too_large'),
});
const limitArchive = bodyLimit({
  maxSize: 64 * 1024 * 1024,
  onError: (c) => failure(c, 413, 'payload_too_large'),
});
root.use('*', (c, next) =>
  c.req.path === '/api/admin/import-export/courses' ? limitArchive(c, next) :
  agentUpload(c.req.method, c.req.path) ? limitUpload(c, next) :
  c.req.path.startsWith('/api/admin/courses/') || c.req.path === '/api/admin/courses' ||
    (c.req.method === 'PATCH' && /^\/api\/admin\/video\/[0-9a-f-]{36}$/.test(c.req.path))
    ? next()
    : limitBody(c, next),
);
root.onError((error, c) =>
  error instanceof ApiProblem
    ? failure(c, error.status, error.code)
    : error instanceof HTTPException && error.status < 500
      ? failure(c, error.status, 'invalid_request')
      : failure(c, 500, 'internal_error'),
);
root.notFound((c) => failure(c, 404, 'not_found'));
root.get('/metrics', async c => {
  const authorization = c.req.header('authorization');
  if (!metricsAuthorized(authorization)) {
    if (/^Bearer(?:\s|$)/i.test(authorization ?? '')) return failure(c, 403, 'forbidden');
    return failure(c, 404, 'not_found');
  }
  return c.text(await metrics(), 200, { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8' });
});
// Browser, public, and provider routes reject bearer credentials as a class. Only a
// declared operation or the MCP dispatcher can receive an authenticated agent.
root.use('*', async (c, next) => {
  const authorization = c.req.header('authorization');
  const isAgent = agentPath(c.req.method, c.req.path);
  if (!isAgent && !/^Bearer(?:\s|$)/i.test(authorization ?? '')) return next();
  if (!isAgent) return failure(c, 403, 'forbidden');
  if (!authorization) return failure(c, 401, 'unauthenticated');
  if (!(await schemaReady())) return failure(c, 503, 'schema_unavailable');
  await limitRequest(c.req.raw.headers, 'agent-address', 'authenticate', 240);
  const agent = await authenticate(authorization);
  await limitCounter('agent-token:' + agent.tokenId, 120);
  if (c.req.path === '/api/mcp') {
    const origin = c.req.header('origin');
    if (origin && origin !== new URL(bootstrap().APP_URL).origin)
      return failure(c, 403, 'forbidden');
    return mcp(c, agent);
  }
  return rest(c, agent);
});
root.get('/v1/openapi.json', (c) => c.json(description()));
const live = createRoute({
  method: 'get',
  path: '/health/live',
  responses: { 200: json(z.object({ live: z.boolean() }), 'Process is alive') },
});
const app = root.openapi(live, (c) => c.json({ live: true }, 200));
app.use('*', async (c, next) => {
  if (!(await schemaReady())) return failure(c, 503, 'schema_unavailable');
  await next();
});
const ready = app.openapi(
  createRoute({
    method: 'get',
    path: '/health/ready',
    responses: { 200: json(z.object({ ready: z.boolean() }), 'Schema matches this build') },
  }),
  (c) => c.json({ ready: true }, 200),
);
ready.use('/admin/*', requireAdmin);
// Better Auth administrative management is reserved for the platform's guarded API.
ready.all('/auth/admin/*', (c) => failure(c, 404, 'not_found'));
ready.on(['GET', 'POST'], '/auth/*', async (c) => {
  if (
    ['/api/auth/request-password-reset', '/api/auth/send-verification-email'].includes(
      c.req.path.replace(/\/$/, ''),
    ) &&
    !(await getSetting('email.smtp'))
  )
    return failure(c, 503, 'email_not_configured');
  const headers = new Headers(c.req.raw.headers);
  headers.set('x-courses-client', clientAddress(headers, await getSetting('auth.trustedProxies')));
  const response = await handleAuth(new Request(c.req.raw, { headers }));
  if (response.status < 400) return response;
  const data = await response
    .clone()
    .json()
    .catch(() => ({}));
  const errorHeaders = new Headers(response.headers);
  errorHeaders.delete('content-length');
  errorHeaders.set('content-type', 'application/json');
  return new Response(
    JSON.stringify({ error: { code: data.code ?? 'auth_error', requestId: c.get('requestId') } }),
    { status: response.status, headers: errorHeaders },
  );
});
export const apiApp = ready
  .openapi(
    createRoute({
      method: 'get',
      path: '/admin/status',
      responses: { 200: json(z.object({ authorized: z.boolean() }), 'Administrative session') },
    }),
    (c) => c.json({ authorized: true }, 200),
  )
  .route('/admin', adminRoutes)
  .route('/', routes);
apiApp.get('/openapi.json', (c) => {
  const doc = apiApp.getOpenAPIDocument({
    openapi: '3.0.3',
    info: { title: 'Courses API', version: '1.0.0' },
  });
  for (const item of Object.values(doc.paths)) {
    for (const operation of Object.values(item ?? {})) {
      if (operation && typeof operation === 'object' && 'responses' in operation)
        Object.assign(operation, { 'x-token-permission': 'unavailable' });
    }
  }
  return c.json(doc);
});
export type Api = typeof apiApp;
