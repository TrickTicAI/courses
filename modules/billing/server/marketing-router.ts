import { createRoute, z } from '@hono/zod-openapi';
import { setCookie } from 'hono/cookie';
import { getAuth } from '../../../platform/auth';
import { bootstrap } from '../../../platform/settings/bootstrap';
import { json } from '../../../platform/http/router';
import {
  body,
  commerceRouter,
  CommerceError,
  errors,
  localeSchema,
  currencySchema,
  majorAmount,
  minorUnits,
} from '../../orders';
import { joinAffiliates, recordPayout, referralVisit } from './affiliates';
import { recoveryLink, unsubscribeRecovery } from './recovery';

const cookie = { httpOnly: true, sameSite: 'Lax' as const, path: '/' };
const redirection = { 302: { description: 'Return to the school' }, ...errors };
const token = z.object({ token: z.uuid() });
export const marketingRoutes = commerceRouter()
  .openapi(
    createRoute({
      method: 'get',
      path: '/referral/{code}',
      request: {
        params: z.object({ code: z.uuid() }),
        query: z.object({ locale: localeSchema.default('en') }),
      },
      responses: redirection,
    }),
    async (c) => {
      const visit = await referralVisit(c.req.valid('param').code);
      if (visit)
        setCookie(c, 'courses_referral', visit.value, {
          ...cookie,
          maxAge: visit.maxAge,
          secure: bootstrap().APP_URL.startsWith('https:'),
        });
      c.header('Cache-Control', 'private, no-store');
      return c.redirect('/' + c.req.valid('query').locale + '/offers', 302);
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/recovery/{token}',
      request: { params: token },
      responses: redirection,
    }),
    async (c) => {
      const token = c.req.valid('param').token,
        path = await recoveryLink(token);
      if (!path) throw new CommerceError(404, 'order_not_found');
      setCookie(c, 'courses_recovery', token, {
        ...cookie,
        maxAge: 7 * 86400,
        secure: bootstrap().APP_URL.startsWith('https:'),
      });
      c.header('Cache-Control', 'private, no-store');
      c.header('Referrer-Policy', 'no-referrer');
      return c.redirect(path + '?resume=1', 302);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/recovery/{token}/unsubscribe',
      request: { params: token },
      responses: { 200: json(z.object({ saved: z.boolean() }), 'Reminders disabled'), ...errors },
    }),
    async (c) => {
      await unsubscribeRecovery(c.req.valid('param').token);
      return c.json({ saved: true }, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/affiliates',
      responses: {
        200: json(z.object({ saved: z.boolean() }), 'Personal link created'),
        ...errors,
      },
    }),
    async (c) => {
      const actor = await (await getAuth()).api.getSession({ headers: c.req.raw.headers });
      if (!actor || actor.user.banned) throw new CommerceError(401, 'unauthenticated');
      await joinAffiliates(actor.user.id);
      return c.json({ saved: true }, 200);
    },
  );
export const payoutRoutes = commerceRouter().openapi(
  createRoute({
    method: 'post',
    path: '/payouts',
    request: {
      body: body(
        z.object({
          affiliateId: z.string().min(1),
          currency: currencySchema,
          amount: majorAmount,
          reference: z.string().trim().min(1).max(140),
        }),
      ),
    },
    responses: { 201: json(z.object({ id: z.uuid() }), 'Manual payout recorded'), ...errors },
  }),
  async (c) => {
    const actor = await (await getAuth()).api.getSession({ headers: c.req.raw.headers });
    if (actor?.user.role !== 'owner') throw new CommerceError(403, 'forbidden');
    const input = c.req.valid('json');
    const id = await recordPayout(
      actor.user.id,
      input.affiliateId,
      input.currency,
      minorUnits(input.amount, input.currency),
      input.reference,
    );
    return c.json({ id }, 201);
  },
);
