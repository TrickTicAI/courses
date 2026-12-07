import { createRoute, z } from '@hono/zod-openapi';
import { body, errors, json, router } from '../../../platform/http/router';
import { adminReset, auditList, changeUser, listInvites, revokeInvite, userList } from './account';
import { idParam, invite, inviteInput, link, locale, ok, page, person, role } from './model';
import { createInvite } from './registration';
import { policyInput,savePolicy,resetFactor } from './security';
const success = { ...errors, 200: json(ok, 'Completed') };
export const adminRoutes = router()
  .openapi(createRoute({method:'put',path:'/security',request:{body:body(policyInput)},responses:success}),
    async c=>c.json(await savePolicy(c.req.raw.headers,c.req.valid('json')),200))
  .openapi(createRoute({method:'post',path:'/users/{id}/reset-factor',request:{params:idParam},responses:success}),
    async c=>c.json(await resetFactor(c.req.raw.headers,c.req.valid('param').id),200))
  .openapi(
    createRoute({
      method: 'get',
      path: '/users',
      request: {
        query: page.extend({
          groupId: z.uuid().optional(),
          search: z.string().trim().max(120).optional(),
        }),
      },
      responses: {
        ...errors,
        200: json(z.object({ items: z.array(person), total: z.int() }), 'User directory'),
      },
    }),
    async (c) => {
      const i = c.req.valid('query');
      return c.json(await userList(c.req.raw.headers, i.search, i.limit, i.offset, i.groupId), 200);
    },
  )
  .openapi(
    createRoute({
      method: 'patch',
      path: '/users/{id}',
      request: {
        params: idParam,
        body: body(
          z.union([z.object({ role }).strict(), z.object({ banned: z.boolean() }).strict()]),
        ),
      },
      responses: success,
    }),
    async (c) =>
      c.json(
        await changeUser(c.req.raw.headers, c.req.valid('param').id, c.req.valid('json')),
        200,
      ),
  )
  .openapi(
    createRoute({
      method: 'delete',
      path: '/users/{id}',
      request: { params: idParam },
      responses: success,
    }),
    async (c) =>
      c.json(await changeUser(c.req.raw.headers, c.req.valid('param').id, { remove: true }), 200),
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/users/{id}/reset-link',
      request: { params: idParam, body: body(z.object({ locale }).strict()) },
      responses: { ...errors, 201: json(z.object({ url: z.url() }), 'One-time reset link') },
    }),
    async (c) =>
      c.json(
        await adminReset(c.req.raw.headers, c.req.valid('param').id, c.req.valid('json').locale),
        201,
      ),
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/invitations',
      request: { body: body(inviteInput) },
      responses: {
        ...errors,
        201: json(
          link.extend({
            id: z.uuid(),
            delivery: z.enum(['link_only', 'queued', 'not_configured']),
          }),
          'Invitation issued',
        ),
      },
    }),
    async (c) => c.json(await createInvite(c.req.raw.headers, c.req.valid('json')), 201),
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/invitations',
      request: { query: page },
      responses: {
        ...errors,
        200: json(z.object({ items: z.array(invite) }), 'Invitation history'),
      },
    }),
    async (c) => {
      const i = c.req.valid('query');
      return c.json(await listInvites(c.req.raw.headers, i.limit, i.offset), 200);
    },
  )
  .openapi(
    createRoute({
      method: 'delete',
      path: '/invitations/{id}',
      request: { params: z.object({ id: z.uuid() }) },
      responses: success,
    }),
    async (c) => c.json(await revokeInvite(c.req.raw.headers, c.req.valid('param').id), 200),
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/audit',
      request: { query: page },
      responses: {
        ...errors,
        200: json(
          z.object({
            items: z.array(
              z.object({
                id: z.uuid(),
                actorId: z.string().nullable(),
                action: z.string(),
                subject: z.string(),
                createdAt: z.iso.datetime(),
              }),
            ),
          }),
          'Audit log',
        ),
      },
    }),
    async (c) => {
      const i = c.req.valid('query');
      return c.json(await auditList(c.req.raw.headers, i.limit, i.offset), 200);
    },
  );
