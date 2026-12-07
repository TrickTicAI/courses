import { messages } from '../../../platform/i18n/messages.gen';
import { GrowProvider } from './grow';
import { type InterfaceLocale } from '../../../platform/i18n/locales';
import Stripe from 'stripe';
import { stripePlanEvent, type PlanEvent } from './stripe-plans';
import { z } from 'zod';
import { getSetting } from '../../../platform/settings';
import { bootstrap } from '../../../platform/settings/bootstrap';
import { CommerceError } from '../../orders';

/** The Stripe API version this integration is written and tested against (the SDK's own). */
export const STRIPE_API_VERSION = '2026-11-18.endive';
export type CheckoutRequest = {
  orderId: string;
  email: string;
  growContact?: { fullName: string; phone: string };
  title: string;
  amountMinor: number;
  currency: string;
  locale: InterfaceLocale;
  createdAt: Date;
  kind?: 'course' | 'bundle' | 'membership' | 'instalment';
  interval?: 'month' | 'year' | null;
  instalments?: number | null;
  taxMode?: 'manual' | 'stripe';
  taxBehavior?: 'inclusive' | 'exclusive';
};
export type PaymentEvent = {
  id: string;
  kind: string;
  at: Date;
  orderId: string;
  intentId: string | null;
  sessionId?: string;
  action: 'pending' | 'paid' | 'cancelled' | 'refunded' | 'disputed';
  amountMinor?: number;
  currency?: string;
  reversedMinor?: number;
  plan?: PlanEvent;
  taxMinor?: number;
  acknowledge?: () => Promise<void>;
};
export interface PaymentProvider {
  testMode: boolean;
  check(contact?: CheckoutRequest['growContact']): Promise<boolean>;
  checkout(order: CheckoutRequest): Promise<{ id: string; url: string; processToken?: string }>;
  refund(orderId: string, intentId: string): Promise<'pending' | 'succeeded'>;
  confirmDispute?(orderId: string, intentId: string): Promise<void>;
  event(payload: Buffer, headers: Headers, callbackUrl?: URL): Promise<PaymentEvent | null>;
}
export const keysSchema = z.object({
  secretKey: z
    .string()
    .regex(/^(sk|rk)_(test|live)_[a-zA-Z0-9_]+$/)
    .max(512),
  webhookSecret: z
    .string()
    .regex(/^whsec_[a-zA-Z0-9_]+$/)
    .max(512),
});
/** The Checkout and reversal events the owner selects for the webhook endpoint in Stripe. */
export const webhookEvents = [
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed',
  'checkout.session.expired',
  'invoice.paid',
  'invoice.payment_failed',
  'invoice.marked_uncollectible',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'charge.refunded',
  'charge.dispute.created',
] as const;
export const webhookAddress = () => new URL('/api/billing/webhook', bootstrap().APP_URL).href;
const ref = (v: string | { id: string } | null | undefined) =>
  typeof v === 'string' ? v : (v?.id ?? null);
const orderMetadata = (v: Stripe.Metadata | null | undefined) => v?.courses_order_id;
// Stripe encodes whole ISK and UGX with two trailing zeroes on the wire.
function stripeFactor(currency: string) {
  return ['ISK', 'UGX'].includes(currency.toUpperCase()) ? 100 : 1;
}
export class StripeProvider implements PaymentProvider {
  readonly client: Stripe;
  readonly testMode: boolean;
  constructor(readonly keys: z.infer<typeof keysSchema>) {
    this.testMode = keys.secretKey.includes('_test_');
    let options: Stripe.StripeConfig = {
      // Pinned: the event and object shapes parsed below are those of this API version.
      apiVersion: STRIPE_API_VERSION,
      maxNetworkRetries: 1,
      timeout: 10000,
    };
    // Only the fixed dummy credential can speak to the task-local HTTP double.
    if (keys.secretKey === 'sk_test_courses_fixture') {
      const origin = process.env.COURSES_TEST_STRIPE_ORIGIN;
      if (!origin) throw new CommerceError(503, 'stripe_fixture_unavailable');
      const url = new URL(origin);
      if (
        url.protocol !== 'http:' ||
        !['127.0.0.1', 'localhost', 'stripe-fixture'].includes(url.hostname)
      )
        throw new CommerceError(503, 'stripe_fixture_unavailable');
      options = { ...options, host: url.hostname, port: Number(url.port || 80), protocol: 'http' };
    }
    this.client = new Stripe(keys.secretKey, options);
  }
  async check() {
    const balance = await this.client.balance.retrieve();
    return balance.livemode === !this.testMode;
  }
  async checkout(order: CheckoutRequest) {
    const base = bootstrap().APP_URL,
      metadata = { courses_order_id: order.orderId };
    const page = new URL('/' + order.locale + '/checkout/' + order.orderId, base);
    const setup = order.kind === 'instalment';
    const membership = order.kind === 'membership';
    const terms = messages[order.locale].billing.selling.priceParts
      .replace('{count}', String(order.instalments))
      .replace(
        '{price}',
        new Intl.NumberFormat(order.locale, { style: 'currency', currency: order.currency }).format(
          order.amountMinor /
            10 **
              (new Intl.NumberFormat('en', {
                style: 'currency',
                currency: order.currency,
              }).resolvedOptions().maximumFractionDigits ?? 2),
        ),
      );
    const session = await this.client.checkout.sessions
      .create(
        {
          mode: setup ? 'setup' : membership ? 'subscription' : 'payment',
          customer_email: order.email,
          locale: order.locale === 'ar' ? 'auto' : order.locale,
          client_reference_id: order.orderId,
          metadata,
          payment_intent_data: !membership && !setup ? { metadata } : undefined,
          subscription_data: membership ? { metadata } : undefined,
          customer_creation: setup ? 'always' : undefined,
          setup_intent_data: setup ? { metadata } : undefined,
          currency: setup ? order.currency.toLowerCase() : undefined,
          allowed_payment_method_types: setup ? ['card'] : undefined,
          custom_text: setup ? { submit: { message: terms } } : undefined,
          automatic_tax: !setup && order.taxMode === 'stripe' ? { enabled: true } : undefined,
          billing_address_collection: order.taxMode === 'stripe' ? 'required' : undefined,

          adaptive_pricing: setup ? undefined : { enabled: false },
          line_items: setup
            ? undefined
            : [
                {
                  quantity: 1,
                  price_data: {
                    product_data: { name: order.title },
                    recurring: membership ? { interval: order.interval ?? 'month' } : undefined,
                    tax_behavior: order.taxMode === 'stripe' ? order.taxBehavior : undefined,
                    unit_amount: order.amountMinor * stripeFactor(order.currency),
                    currency: order.currency.toLowerCase(),
                  },
                },
              ],
          success_url: page.href + '?return=success',
          cancel_url: page.href + '?return=cancel',
          expires_at: Math.floor(order.createdAt.getTime() / 1000) + 3600,
        },
        { idempotencyKey: 'checkout-' + order.orderId },
      )
      .catch((error) => {
        // A rejected parameter cannot have created a session. Ambiguous network errors remain retryable.
        if (error instanceof Stripe.errors.StripeInvalidRequestError && error.statusCode === 400)
          throw new CommerceError(409, 'checkout_rejected');
        throw error;
      });
    if (!session.url) throw new CommerceError(502, 'provider_unavailable');
    return { id: session.id, url: session.url };
  }
  async refund(orderId: string, intentId: string) {
    const result = await this.client.refunds.create(
      { payment_intent: intentId, metadata: { courses_order_id: orderId } },
      { idempotencyKey: 'refund-' + orderId },
    );
    if (result.status === 'failed' || result.status === 'canceled')
      throw new CommerceError(502, 'refund_failed');
    return result.status === 'succeeded' ? ('succeeded' as const) : ('pending' as const);
  }
  async event(payload: Buffer, headers: Headers): Promise<PaymentEvent | null> {
    let event: Stripe.Event;
    try {
      event = this.client.webhooks.constructEvent(
        payload,
        headers.get('stripe-signature') ?? '',
        this.keys.webhookSecret,
      );
    } catch {
      throw new CommerceError(400, 'invalid_signature');
    }
    if (event.livemode === this.testMode) throw new CommerceError(400, 'wrong_payment_mode');
    const base = { id: event.id, kind: event.type, at: new Date(event.created * 1000) };
    const planEvent = await stripePlanEvent(this.client, event);
    if (planEvent) return planEvent;
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded':
      case 'checkout.session.async_payment_failed':
      case 'checkout.session.expired': {
        const session = event.data.object,
          orderId = orderMetadata(session.metadata);
        if (!orderId || session.mode !== 'payment') return null;
        const action =
          event.type === 'checkout.session.expired' ||
          event.type === 'checkout.session.async_payment_failed'
            ? 'cancelled'
            : session.payment_status === 'paid'
              ? 'paid'
              : 'pending';
        return {
          ...base,
          orderId,
          intentId: ref(session.payment_intent),
          sessionId: session.id,
          taxMinor: (session.total_details?.amount_tax ?? 0) / stripeFactor(session.currency ?? ''),
          action,
          amountMinor:
            session.amount_total !== null && session.currency
              ? session.amount_total / stripeFactor(session.currency)
              : undefined,
          currency: session.currency?.toUpperCase(),
        };
      }
      case 'charge.refunded':
      case 'charge.dispute.created': {
        const obj = event.data.object;
        let intentId = ref(obj.payment_intent);
        if (!intentId && obj.object === 'dispute') {
          intentId = ref((await this.client.charges.retrieve(ref(obj.charge)!)).payment_intent);
        }
        if (!intentId) return null;
        let orderId =
          orderMetadata(obj.metadata) ??
          orderMetadata((await this.client.paymentIntents.retrieve(intentId)).metadata);
        // Stripe Billing charges refer to an invoice payment rather than inheriting the subscription metadata.
        let plan: PlanEvent | undefined;
        let invoiceTotal: number | undefined,
          taxMinor: number | undefined,
          currency: string | undefined;
        if (!orderId) {
          const links = await this.client.invoicePayments.list({
            payment: { type: 'payment_intent', payment_intent: intentId },
            limit: 1,
          });
          const invoiceId = ref(links.data[0]?.invoice);
          if (!invoiceId) return null;
          const invoice = await this.client.invoices.retrieve(invoiceId);
          const parent = invoice.parent?.subscription_details;
          orderId = orderMetadata(parent?.metadata);
          if (!orderId || !parent) return null;
          plan = {
            customerId: ref(invoice.customer)!,
            subscriptionId: ref(parent.subscription)!,
            initial: invoice.billing_reason === 'subscription_create',
            invoiceId,
          };
          invoiceTotal = invoice.total / stripeFactor(invoice.currency);
          taxMinor =
            (invoice.total - (invoice.total_excluding_tax ?? invoice.total)) /
            stripeFactor(invoice.currency);
          currency = invoice.currency.toUpperCase();
        }
        return {
          ...base,
          orderId,
          intentId,
          plan,
          amountMinor: invoiceTotal,
          taxMinor,
          currency,
          action: event.type === 'charge.refunded' ? 'refunded' : 'disputed',
          reversedMinor:
            obj.object === 'charge' ? obj.amount_refunded / stripeFactor(obj.currency) : undefined,
        };
      }
      default:
        return null;
    }
  }
}
export async function stripeBilling() {
  const keys = await getSetting('payments.stripe');
  if (!keys) throw new CommerceError(503, 'payments_not_configured');
  return new StripeProvider(keys);
}
export function configuredProvider(keys: z.infer<typeof keysSchema> | null): PaymentProvider {
  if (!keys) throw new CommerceError(503, 'payments_not_configured');
  return new StripeProvider(keys);
}
export async function paymentProvider(
  name: 'stripe' | 'grow' = 'stripe',
): Promise<PaymentProvider> {
  if (name === 'grow') {
    const config = await getSetting('billing.grow');
    if (!config) throw new CommerceError(503, 'payments_not_configured');
    return new GrowProvider(config);
  }
  return configuredProvider(await getSetting('payments.stripe'));
}
export async function providerCall<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (error instanceof CommerceError) throw error;
    throw new CommerceError(502, 'provider_unavailable');
  }
}
