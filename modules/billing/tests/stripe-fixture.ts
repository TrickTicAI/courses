/** Run only inside a test process. The Stripe SDK sends real form-encoded HTTP to this double. */
import { createServer } from 'node:http';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import Stripe from 'stripe';

export const fixtureKeys = {
  secretKey: 'sk_test_courses_fixture',
  webhookSecret: 'whsec_' + randomUUID().replaceAll('-', ''),
};
export async function startStripeFixture(host = '127.0.0.1', port = 0) {
  const sessions = new Map<
    string,
    {
      id: string;
      url: string;
      orderId: string;
      intentId: string;
      amount: number;
      currency: string;
      successUrl: string;
    }
  >();
  const subscriptionStatus = new Map<string, string>();
  const schedules = new Map<string, URLSearchParams>();
  const periodEnd = Math.floor(Date.now() / 1000) + 30 * 86400;
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    const form = new URLSearchParams(Buffer.concat(chunks).toString());
    function reply(value: unknown, status = 200) {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(value));
    }
    if (req.headers.authorization !== 'Bearer ' + fixtureKeys.secretKey)
      return reply({ error: { message: 'fixture key required' } }, 401);
    if (req.url?.startsWith('/v1/subscriptions/')) {
      const id = req.url.split('/').pop()!;
      return reply({
        id,
        status: subscriptionStatus.get(id) ?? 'active',
        cancel_at: form.get('cancel_at_period_end') === 'true' ? periodEnd : null,
        items: { data: [{ current_period_end: periodEnd }] },
      });
    }
    if (req.url === '/v1/billing_portal/sessions')
      return reply({ url: 'https://billing.stripe.test/portal' });
    if (req.url?.startsWith('/v1/setup_intents/')) {
      const orderId = req.url.split('seti_').pop();
      return reply({
        status: 'succeeded',
        customer: 'cus_' + orderId,
        payment_method: 'pm_' + orderId,
      });
    }
    if (req.url === '/v1/products') return reply({ id: 'prod_fixture' });
    if (req.url === '/v1/subscription_schedules') {
      schedules.set(form.get('phases[0][metadata][courses_order_id]')!, form);
      return reply({ id: 'schedule_fixture' });
    }
    if (req.url === '/v1/balance') return reply({ object: 'balance', livemode: false });
    if (req.url === '/v1/checkout/sessions' && req.method === 'POST') {
      if (form.get('line_items[0][price_data][unit_amount]') === '1')
        return reply(
          { error: { type: 'invalid_request_error', message: 'Amount too small' } },
          400,
        );
      const orderId = form.get('metadata[courses_order_id]')!,
        id = 'cs_test_' + orderId;
      const item = sessions.get(orderId) ?? {
        id,
        orderId,
        intentId: 'pi_' + orderId,
        url: 'https://checkout.stripe.test/' + id,
        successUrl: form.get('success_url')!,
        amount: Number(form.get('line_items[0][price_data][unit_amount]')),
        currency: form.get('line_items[0][price_data][currency]')!,
      };
      sessions.set(orderId, item);
      return reply({ id: item.id, url: item.url });
    }
    if (req.url?.startsWith('/v1/payment_intents/')) {
      const item = [...sessions.values()].find(
        (s) => req.url === '/v1/payment_intents/' + s.intentId,
      );
      if (item) return reply({ id: item.intentId, metadata: { courses_order_id: item.orderId } });
    }
    if (req.url === '/v1/refunds' && req.method === 'POST') {
      const item = sessions.get(form.get('metadata[courses_order_id]')!);
      if (item?.intentId === form.get('payment_intent'))
        return reply({ id: 're_' + item?.orderId, status: 'succeeded' });
    }
    reply({ error: { message: 'unknown fixture resource' } }, 404);
  });
  server.listen(port, host);
  await once(server, 'listening');
  const bound = (server.address() as AddressInfo).port;
  return {
    origin: 'http://' + host + ':' + bound,
    sessions,
    subscriptionStatus,
    schedules,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      ),
  };
}
export function signedEvent(
  session: { id: string; orderId: string; intentId: string; amount: number; currency: string },
  type: string,
  paid = true,
  id = 'evt_' + randomUUID(),
) {
  const base = {
    metadata: { courses_order_id: session.orderId },
    payment_intent: session.intentId,
  };
  const object =
    type === 'charge.refunded'
      ? {
          ...base,
          object: 'charge',
          id: 'ch_fixture',
          amount_refunded: session.amount,
          currency: session.currency,
        }
      : type === 'charge.dispute.created'
        ? { ...base, metadata: {}, object: 'dispute', charge: 'ch_fixture', id: 'dp_fixture' }
        : {
            ...base,
            object: 'checkout.session',
            id: session.id,
            mode: 'payment',
            payment_status: paid ? 'paid' : 'unpaid',
            amount_total: session.amount,
            currency: session.currency,
          };
  const payload = JSON.stringify({
    id,
    type,
    object: 'event',
    created: Math.floor(Date.now() / 1000),
    livemode: false,
    data: { object },
  });
  const signature = Stripe.webhooks.generateTestHeaderString({
    payload,
    secret: fixtureKeys.webhookSecret,
  });
  return { payload, signature };
}

export function signedObject(type: string, object: object, at = Math.floor(Date.now() / 1000)) {
  const payload = JSON.stringify({
    id: 'evt_' + randomUUID(),
    object: 'event',
    livemode: false,
    created: at,
    type,
    data: { object },
  });
  return {
    payload,
    signature: Stripe.webhooks.generateTestHeaderString({
      payload,
      secret: fixtureKeys.webhookSecret,
    }),
  };
}
export function invoiceEvent(orderId: string, amount: number, currency: string, initial = true) {
  const invoiceId = 'in_' + randomUUID(),
    periodEnd = Math.floor(Date.now() / 1000) + (initial ? 30 : 60) * 86400;
  return signedObject('invoice.paid', {
    id: invoiceId,
    customer: 'cus_' + orderId,
    currency,
    amount_paid: amount,
    total: amount,
    total_excluding_tax: amount,
    billing_reason: initial ? 'subscription_create' : 'subscription_cycle',
    parent: {
      subscription_details: {
        subscription: 'sub_' + orderId,
        metadata: { courses_order_id: orderId },
      },
    },
    lines: { data: [{ period: { end: periodEnd } }] },
    payments: { data: [{ status: 'paid', payment: { payment_intent: 'pi_' + invoiceId } }] },
  });
}
export function subscriptionEvent(orderId: string, status: string, cancelAt: number | null = null) {
  return signedObject(
    status === 'canceled' ? 'customer.subscription.deleted' : 'customer.subscription.updated',
    {
      id: 'sub_' + orderId,
      metadata: { courses_order_id: orderId },
      customer: 'cus_' + orderId,
      status,
      cancel_at: cancelAt,
      cancel_at_period_end: !!cancelAt,
      items: { data: [{ current_period_end: cancelAt }] },
    },
  );
}
