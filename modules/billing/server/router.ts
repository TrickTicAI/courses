import { getCookie } from 'hono/cookie';
import { marketingRoutes } from './marketing-router';
import { createRoute, z } from '@hono/zod-openapi';
import { getAuth } from '../../../platform/auth';
import { limitRequest } from '../../../platform/auth/rate-limit';
import { json } from '../../../platform/http/router';
import { rawWebhookBody } from '../../../platform/http/webhooks';
import {
  body,
  CommerceError,
  commerceRouter,
  errors,
  localeSchema,
  orderStatusSchema,
} from '../../orders';
import { checkoutInput, checkoutStatus, startCheckout } from './checkout';
import { orderDocuments } from './documents';
import { invoicePdf } from './invoice-pdf';
import { managePlan } from './plans';
import { acceptEvent, claimExistingOrder } from './fulfilment';
import { paymentProvider, providerCall } from './provider';
import { codeSchema } from '../../coupons';
import { courseOffer } from './catalog';
const session = async (headers: Headers) => {
  const user = (await (await getAuth()).api.getSession({ headers }))?.user;
  return user && !user.banned ? user : null;
};
// Per client address: coupon guessing, and orders that hold coupon uses and open Stripe sessions.
const limited = { ...errors, 429: errors[400] };
const limitCheckout = (headers: Headers) => limitRequest(headers, 'billing', 'checkout', 60);
const orderResult = z.object({
  orderId: z.uuid(),
  status: orderStatusSchema,
  checkoutUrl: z.url().nullable(),
});
const courseParam = z.object({ courseId: z.uuid() });
const documentRequest = {
  params: z.object({ orderId: z.uuid() }),
  headers: z.object({ 'x-checkout-key': z.uuid().optional() }),
};
export const routes = commerceRouter()
  .route('/', marketingRoutes)
  .openapi(
    createRoute({
      method: 'post',
      path: '/grow/webhook',
      responses: {
        200: json(z.object({ received: z.boolean() }), 'Verified Grow event'),
        ...errors,
      },
    }),
    async (c) => {
      const provider = await paymentProvider('grow');
      let raw: Buffer;
      try {
        raw = await rawWebhookBody(c.req.raw);
      } catch (e) {
        if (e instanceof RangeError) throw new CommerceError(413, 'payload_too_large');
        throw e;
      }
      const event = await providerCall(() =>
        provider.event(raw, c.req.raw.headers, new URL(c.req.url)),
      );
      if (event) {
        await acceptEvent(event, provider.testMode, 'grow');
        if (event.acknowledge) await providerCall(event.acknowledge);
      }
      return c.json({ received: true }, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/orders/{orderId}/documents',
      request: documentRequest,
      responses: {
        200: json(
          z.array(z.object({ number: z.int(), kind: z.enum(['invoice', 'credit']) })),
          'Available documents',
        ),
        ...errors,
      },
    }),
    async (c) => {
      const docs = await orderDocuments(
        c.req.valid('param').orderId,
        await session(c.req.raw.headers),
        c.req.valid('header')['x-checkout-key'],
      );
      return c.json(
        docs.map(({ number, kind }) => ({ number, kind })),
        200,
      );
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/orders/{orderId}/documents/{number}',
      request: {
        ...documentRequest,
        params: documentRequest.params.extend({ number: z.coerce.number().int().positive() }),
      },
      responses: {
        200: {
          description: 'Localized PDF',
          content: { 'application/pdf': { schema: { type: 'string', format: 'binary' } } },
        },
        ...errors,
      },
    }),
    async (c) => {
      const { orderId, number } = c.req.valid('param');
      const doc = (
        await orderDocuments(
          orderId,
          await session(c.req.raw.headers),
          c.req.valid('header')['x-checkout-key'],
        )
      ).find((d) => d.number === number);
      if (!doc) throw new CommerceError(404, 'order_not_found');
      return c.body(new Uint8Array(await invoicePdf(doc)).buffer, 200, {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="' + doc.kind + '-' + doc.number + '.pdf"',
        'Cache-Control': 'private, no-store',
      });
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/plans/{orderId}/manage',
      request: {
        params: z.object({ orderId: z.uuid() }),
        body: body(z.object({ locale: localeSchema, cancel: z.boolean() })),
      },
      responses: { 200: json(z.object({ url: z.url().nullable() }), 'Member billing'), ...errors },
    }),
    async (c) => {
      const actor = await session(c.req.raw.headers);
      if (!actor) throw new CommerceError(401, 'unauthenticated');
      const { locale, cancel } = c.req.valid('json');
      return c.json(await managePlan(c.req.valid('param').orderId, actor.id, locale, cancel), 200);
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/courses/{courseId}/offer',
      request: { params: courseParam, query: z.object({ coupon: codeSchema.optional() }) },
      responses: {
        200: json(
          z.object({
            courseId: z.uuid(),
            title: z.string(),
            amountMinor: z.int(),
            currency: z.string(),
            originalMinor: z.int(),
            discountMinor: z.int(),
            netMinor: z.int(),
            taxMinor: z.int(),
            automaticTax: z.boolean(),
            providerModes: z.object({ grow: z.boolean().optional() }),
            providers: z.array(z.enum(['stripe', 'grow'])),
            recoveryEnabled: z.boolean(),
            available: z.boolean(),
            guestCheckout: z.boolean(),
            testMode: z.boolean().nullable(),
          }),
          'Published course offer',
        ),
        ...limited,
      },
    }),
    async (c) => {
      const { coupon } = c.req.valid('query');
      if (coupon) await limitRequest(c.req.raw.headers, 'billing', 'coupon', 30);
      return c.json(await courseOffer(c.req.valid('param').courseId, coupon), 200);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/checkout',
      request: { body: body(checkoutInput) },
      responses: { 200: json(orderResult, 'Checkout or immediate enrolment'), ...limited },
    }),
    async (c) => {
      await limitCheckout(c.req.raw.headers);
      return c.json(
        await startCheckout(c.req.valid('json'), await session(c.req.raw.headers), false, {
          affiliate: getCookie(c, 'courses_referral'),
          recovery: getCookie(c, 'courses_recovery'),
        }),
        200,
      );
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/enrol',
      request: {
        body: body(checkoutInput.pick({ courseId: true, locale: true, requestKey: true })),
      },
      responses: { 200: json(orderResult, 'Free enrolment'), ...limited },
    }),
    async (c) => {
      await limitCheckout(c.req.raw.headers);
      return c.json(
        await startCheckout(c.req.valid('json'), await session(c.req.raw.headers), true),
        200,
      );
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/checkout/{orderId}',
      request: {
        params: z.object({ orderId: z.uuid() }),
        headers: z.object({ 'x-checkout-key': z.uuid().optional() }),
      },
      responses: {
        200: json(
          orderResult.omit({ checkoutUrl: true }).extend({
            claimable: z.boolean(),
            kind: z.enum(['course', 'bundle', 'membership', 'instalment']),
            netMinor: z.int(),
            taxMinor: z.int(),
            course: z.object({ id: z.uuid(), slug: z.string(), title: z.string() }),
            amountMinor: z.int(),
            currency: z.string(),
            orderedAt: z.iso.datetime(),
          }),
          'Current order state',
        ),
        ...errors,
      },
    }),
    async (c) =>
      c.json(
        await checkoutStatus(
          c.req.valid('param').orderId,
          (await session(c.req.raw.headers)) ?? undefined,
          c.req.valid('header')['x-checkout-key'],
        ),
        200,
      ),
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/checkout/{orderId}/claim',
      request: {
        params: z.object({ orderId: z.uuid() }),
        body: body(z.object({ locale: localeSchema })),
      },
      responses: {
        200: json(z.object({ orderId: z.uuid(), courseId: z.uuid() }), 'Guest order linked'),
        ...errors,
      },
    }),
    async (c) =>
      c.json(
        await claimExistingOrder(
          c.req.valid('param').orderId,
          await session(c.req.raw.headers),
          c.req.valid('json').locale,
        ),
        200,
      ),
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/webhook',
      description: 'Stripe event JSON. Signature covers the exact raw bytes; maximum 1 MiB.',
      // Describe the wire object without installing a JSON parser ahead of signature verification.
      request: {
        headers: z.object({ 'stripe-signature': z.string().min(1) }),
        body: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['id', 'type', 'created', 'livemode', 'data'],
                properties: {
                  id: { type: 'string' },
                  type: { type: 'string' },
                  created: { type: 'integer' },
                  livemode: { type: 'boolean' },
                  data: { type: 'object' },
                },
              },
            },
          },
        },
      },
      responses: {
        200: json(z.object({ received: z.boolean() }), 'Verified event handled or ignored'),
        ...errors,
      },
    }),
    async (c) => {
      const provider = await paymentProvider();
      let payload: Buffer;
      try {
        payload = await rawWebhookBody(c.req.raw);
      } catch (e) {
        if (e instanceof RangeError) throw new CommerceError(413, 'payload_too_large');
        throw e;
      }
      const event = await providerCall(() => provider.event(payload, c.req.raw.headers));
      if (event) await acceptEvent(event, provider.testMode);
      return c.json({ received: true }, 200);
    },
  );