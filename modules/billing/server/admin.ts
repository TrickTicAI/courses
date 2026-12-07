import { growContact } from './grow';
import { payoutRoutes } from './marketing-router';
import { createRoute, z } from '@hono/zod-openapi';
import { getAuth } from '../../../platform/auth';
import { json } from '../../../platform/http/router';
import { sellingSettings, growKeys } from '../settings';
import { setSetting } from '../../../platform/settings';
import {
  body,
  CommerceError,
  commerceRouter,
  currencySchema,
  errors,
  majorAmount,
} from '../../orders';
import {
  accessInput,
  connection,
  manualAccess,
  refundOrder,
  recordGrowDispute,
} from './admin-service';
import { keysSchema, paymentProvider, providerCall } from './provider';
import { coursePrice, savePrice } from './prices';
import { overrideInstalment } from './plans';
import { createOffer, offerInput } from './offers';
import { listCoursePrices, listManualGrants } from './catalog';
async function actor(headers: Headers, owner = false) {
  const current = await (await getAuth()).api.getSession({ headers });
  if (!current) throw new CommerceError(401, 'unauthenticated');
  if (owner && current.user.role !== 'owner') throw new CommerceError(403, 'forbidden');
  return current.user.id;
}
const connectionInfo = z.object({
  configured: z.boolean(),
  testMode: z.boolean().nullable(),
  webhookUrl: z.url(),
});
const priceInfo = z.object({ courseId: z.uuid(), amountMinor: z.int(), currency: z.string() });
const courseParam = z.object({ courseId: z.uuid() });
const change = z.object({
  changed: z.boolean(),
  notification: z.enum(['queued', 'not_configured', 'unchanged']),
});
export const adminRoutes = commerceRouter()
  .route('/', payoutRoutes)
  .openapi(
    createRoute({
      method: 'post',
      path: '/orders/{orderId}/grow-dispute',
      request: {
        params: z.object({ orderId: z.uuid() }),
        body: body(z.object({ reference: z.string().trim().min(1).max(120) })),
      },
      responses: {
        200: json(z.object({ saved: z.boolean() }), 'Recorded bank dispute'),
        ...errors,
      },
    }),
    async (c) => {
      await recordGrowDispute(
        c.req.valid('param').orderId,
        c.req.valid('json').reference,
        await actor(c.req.raw.headers, true),
      );
      return c.json({ saved: true }, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'put',
      path: '/grow',
      request: { body: body(z.object({ keys: growKeys.nullable() })) },
      responses: {
        200: json(z.object({ saved: z.boolean() }), 'Grow connection saved'),
        ...errors,
      },
    }),
    async (c) => {
      await actor(c.req.raw.headers, true);
      await setSetting('billing.grow', c.req.valid('json').keys);
      return c.json({ saved: true }, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/grow/check',
      request: { body: body(growContact) },
      responses: {
        200: json(z.object({ connected: z.boolean() }), 'Grow connection verified'),
        ...errors,
      },
    }),
    async (c) => {
      await actor(c.req.raw.headers, true);
      const provider = await paymentProvider('grow');
      return c.json(
        { connected: await providerCall(() => provider.check(c.req.valid('json'))) },
        200,
      );
    },
  )
  .openapi(
    createRoute({
      method: 'put',
      path: '/selling',
      request: { body: body(sellingSettings) },
      responses: {
        200: json(z.object({ saved: z.boolean() }), 'School selling settings'),
        ...errors,
      },
    }),
    async (c) => {
      await actor(c.req.raw.headers, true);
      await setSetting('billing.selling', c.req.valid('json'));
      return c.json({ saved: true }, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/orders/{orderId}/override',
      request: {
        params: z.object({ orderId: z.uuid() }),
        body: body(z.object({ keepAccess: z.boolean() })),
      },
      responses: {
        200: json(z.object({ saved: z.boolean() }), 'Access override recorded'),
        ...errors,
      },
    }),
    async (c) => {
      await overrideInstalment(
        c.req.valid('param').orderId,
        c.req.valid('json').keepAccess,
        await actor(c.req.raw.headers),
      );
      return c.json({ saved: true }, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/offers',
      request: { body: body(offerInput) },
      responses: { 201: json(z.object({ id: z.uuid() }), 'Offer created'), ...errors },
    }),
    async (c) => c.json(await createOffer(c.req.valid('json')), 201),
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/connection',
      responses: { 200: json(connectionInfo, 'Connection metadata'), ...errors },
    }),
    async (c) => c.json(await connection(), 200),
  )
  .openapi(
    createRoute({
      method: 'put',
      path: '/connection',
      request: { body: body(z.object({ keys: keysSchema.nullable() })) },
      responses: { 200: json(connectionInfo, 'Keys updated'), ...errors },
    }),
    async (c) => {
      await actor(c.req.raw.headers, true);
      await setSetting('payments.stripe', c.req.valid('json').keys);
      return c.json(await connection(), 200);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/connection/check',
      responses: {
        200: json(
          z.object({ connected: z.boolean(), testMode: z.boolean() }),
          'Stripe balance endpoint verified',
        ),
        ...errors,
      },
    }),
    async (c) => {
      const provider = await paymentProvider();
      return c.json(
        { connected: await providerCall(() => provider.check()), testMode: provider.testMode },
        200,
      );
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/courses',
      responses: {
        200: json(
          z.object({
            paymentsConnected: z.boolean(),
            defaultCurrency: z.string(),
            items: z.array(
              priceInfo.extend({
                title: z.string(),
                status: z.enum(['draft', 'published', 'archived']),
              }),
            ),
          }),
          'Every course with its price',
        ),
        ...errors,
      },
    }),
    async (c) => c.json(await listCoursePrices(), 200),
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/access',
      responses: {
        200: json(
          z.object({
            items: z.array(
              z.object({
                courseId: z.uuid(),
                title: z.string(),
                userId: z.string(),
                name: z.string(),
                email: z.string(),
                expiresAt: z.iso.datetime().nullable(),
              }),
            ),
          }),
          'Active manual grants',
        ),
        ...errors,
      },
    }),
    async (c) => c.json({ items: await listManualGrants() }, 200),
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/courses/{courseId}/price',
      request: { params: courseParam },
      responses: { 200: json(priceInfo.extend({ title: z.string() }), 'Course price'), ...errors },
    }),
    async (c) => c.json(await coursePrice(c.req.valid('param').courseId, true), 200),
  )
  .openapi(
    createRoute({
      method: 'put',
      path: '/courses/{courseId}/price',
      request: {
        params: courseParam,
        body: body(z.object({ amount: majorAmount, currency: currencySchema })),
      },
      responses: { 200: json(priceInfo, 'Course price updated'), ...errors },
    }),
    async (c) => {
      const { amount, currency } = c.req.valid('json');
      return c.json(await savePrice(c.req.valid('param').courseId, amount, currency), 200);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/access/grant',
      request: { body: body(accessInput) },
      responses: { 200: json(change, 'Manual access updated'), ...errors },
    }),
    async (c) =>
      c.json(await manualAccess(c.req.valid('json'), true, await actor(c.req.raw.headers)), 200),
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/access/revoke',
      request: { body: body(accessInput.omit({ expiresAt: true })) },
      responses: { 200: json(change, 'Manual source revoked'), ...errors },
    }),
    async (c) =>
      c.json(await manualAccess(c.req.valid('json'), false, await actor(c.req.raw.headers)), 200),
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/orders/{orderId}/refund',
      request: { params: z.object({ orderId: z.uuid() }) },
      responses: {
        200: json(
          z.object({ status: z.enum(['refunded', 'refund_pending', 'disputed']) }),
          'Full refund',
        ),
        ...errors,
      },
    }),
    async (c) =>
      c.json(await refundOrder(c.req.valid('param').orderId, await actor(c.req.raw.headers)), 200),
  );