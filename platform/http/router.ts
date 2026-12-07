import { OpenAPIHono, z } from '@hono/zod-openapi';
import type { ZodType } from 'zod';
import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
export const json = <S extends ZodType>(schema: S, description: string) => ({
  description,
  content: { 'application/json': { schema } },
});
export type HttpEnv = { Variables: { requestId: string } };
export function failure(c: Context<HttpEnv>, status: ContentfulStatusCode, code: string) {
  return c.json({ error: { code, requestId: c.get('requestId') } }, status);
}
export const router = () =>
  new OpenAPIHono<HttpEnv>({
    defaultHook: (result, c) => {
      if (!result.success) return failure(c, 400, 'invalid_input');
    },
  });

/** Throw from a service to roll back the transaction and expose a stable error code. */
export class ApiProblem extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409 | 422 | 429 | 502 | 503,
    readonly code: string,
  ) {
    super(code);
  }
}
export const problem = json(
  z.object({ error: z.object({ code: z.string(), requestId: z.string() }) }),
  'Request error',
);
export const errors = {
  400: problem,
  401: problem,
  403: problem,
  404: problem,
  409: problem,
  422: problem,
  429: problem,
  500: problem,
  502: problem,
  503: problem,
};
export const body = <S extends ZodType>(schema: S) => ({
  required: true,
  ...json(schema, 'Request body'),
});
