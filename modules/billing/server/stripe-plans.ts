import type Stripe from 'stripe';
import { CommerceError } from '../../orders';
import type { PaymentEvent } from './provider';

export type PlanEvent = {
  subscriptionId?: string;
  customerId: string;
  invoiceId?: string;
  initial?: boolean;
  paidThrough?: Date;
  cancelAt?: Date | null;
  ended?: boolean;
  setupIntentId?: string;
};
const id = (value: string | { id: string } | null | undefined) =>
  typeof value === 'string' ? value : value?.id;
export async function stripePlanEvent(
  client: Stripe,
  event: Stripe.Event,
): Promise<PaymentEvent | null> {
  const base = {
    id: event.id,
    kind: event.type,
    at: new Date(event.created * 1000),
    intentId: null,
  };
  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    if (
      session.mode !== 'setup' ||
      !session.metadata?.courses_order_id ||
      !id(session.setup_intent) ||
      !id(session.customer)
    )
      return null;
    return {
      ...base,
      action: 'pending',
      orderId: session.metadata.courses_order_id,
      sessionId: session.id,
      plan: { customerId: id(session.customer)!, setupIntentId: id(session.setup_intent)! },
    };
  }
  if (
    event.type === 'customer.subscription.updated' ||
    event.type === 'customer.subscription.deleted' ||
    event.type === 'customer.subscription.created'
  ) {
    const sub = event.data.object,
      orderId = sub.metadata.courses_order_id;
    if (!orderId) return null;
    const cancelAt =
      sub.cancel_at ?? (sub.cancel_at_period_end ? sub.items.data[0]?.current_period_end : null);
    return {
      ...base,
      action: 'pending',
      orderId,
      plan: {
        customerId: id(sub.customer)!,
        subscriptionId: sub.id,
        cancelAt: cancelAt ? new Date(cancelAt * 1000) : null,
        ended: ['canceled', 'unpaid', 'incomplete_expired'].includes(sub.status),
      },
    };
  }
  if (
    event.type !== 'invoice.paid' &&
    event.type !== 'invoice.payment_failed' &&
    event.type !== 'invoice.marked_uncollectible'
  )
    return null;
  const invoice = event.data.object,
    parent = invoice.parent?.subscription_details,
    orderId = parent?.metadata?.courses_order_id;
  if (!parent || !orderId) return null;
  const plan: PlanEvent = {
    invoiceId: invoice.id,
    subscriptionId: id(parent.subscription),
    customerId: id(invoice.customer)!,
    initial: invoice.billing_reason === 'subscription_create',
  };
  if (event.type !== 'invoice.paid') {
    // next_payment_attempt can be null while Billing Automations are still scheduling a retry.
    const sub = await client.subscriptions.retrieve(plan.subscriptionId!);
    return {
      ...base,
      action: 'pending',
      orderId,
      plan: {
        ...plan,
        ended:
          event.type === 'invoice.marked_uncollectible' ||
          ['unpaid', 'canceled', 'incomplete_expired'].includes(sub.status),
      },
    };
  }
  const payments =
    invoice.payments ??
    (await client.invoicePayments.list({ invoice: invoice.id, status: 'paid' }));
  const intentId = id(payments.data.find((p) => p.status === 'paid')?.payment.payment_intent);
  const periodEnd = Math.max(...invoice.lines.data.map((line) => line.period.end));
  if (!intentId || !Number.isFinite(periodEnd) || !plan.customerId)
    throw new CommerceError(409, 'payment_amount_mismatch');
  const factor = ['isk', 'ugx'].includes(invoice.currency) ? 100 : 1;
  return {
    ...base,
    orderId,
    intentId,
    action: 'paid',
    currency: invoice.currency.toUpperCase(),
    amountMinor: invoice.amount_paid / factor,
    taxMinor: (invoice.total - (invoice.total_excluding_tax ?? invoice.total)) / factor,
    plan: { ...plan, paidThrough: new Date(periodEnd * 1000) },
  };
}
