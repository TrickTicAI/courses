import { z } from '@hono/zod-openapi';
import { HTTPException } from 'hono/http-exception';
import { bodyLimit } from 'hono/body-limit';
import { router, failure, json, ApiProblem } from '../../../platform/http/router';
export function courseRouter() {
  const r = router();
  r.use('*', async (c, next) => {
    c.header('Cache-Control', 'private, no-store');
    await next();
  });
  r.use(
    '*',
    bodyLimit({ maxSize: 6 * 1024 * 1024, onError: (c) => failure(c, 413, 'payload_too_large') }),
  );
  r.onError((error, c) => {
    if (error instanceof ApiProblem) return failure(c,error.status,error.code);
    if (error instanceof HTTPException)
      return failure(
        c,
        error.status,
        /^[a-z][a-z_]+$/.test(error.message) ? error.message : 'invalid_request',
      );
    const cause = error.cause as { code?: string } | undefined;
    if (cause?.code === '23505' || cause?.code === '23503')
      return failure(c, 409, 'reference_conflict');
    // Unexpected: keep the cause in the server log under the request ID the client shows.
    console.error(JSON.stringify({ requestId: c.get('requestId'), route: c.req.routePath, error: String(error), cause: String(cause ?? '') }));
    return failure(c, 500, 'internal_error');
  });
  return r;
}
const errorSchema = z
  .object({ error: z.object({ code: z.string(), requestId: z.string() }) })
  .openapi('CourseError');
export const errors = {
  400: json(errorSchema, 'Invalid input'),
  401: json(errorSchema, 'Session required'),
  403: json(errorSchema, 'Access denied'),
  404: json(errorSchema, 'Resource unavailable'),
  409: json(errorSchema, 'Conflict'),
  413: json(errorSchema, 'Payload too large'),
  500: json(errorSchema, 'Internal error'),
  503: json(errorSchema, 'Schema unavailable'),
};
export const body = <S extends z.ZodType>(schema: S) => ({
  required: true,
  content: { 'application/json': { schema } },
});
export const success = <S extends z.ZodType>(schema: S) => ({
  200: json(schema, 'Success'),
  ...errors,
});
export const binary = (...types: string[]) => ({
  200: {
    description: 'File',
    content: Object.fromEntries(
      types.map((mime) => [mime, { schema: { type: 'string' as const, format: 'binary' } }]),
    ),
  },
  ...errors,
});
