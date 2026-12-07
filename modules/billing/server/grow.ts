import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../platform/db';
import { bootstrap } from '../../../platform/settings/bootstrap';
import { unseal } from '../../../platform/settings/crypto';
import { CommerceError, minorUnits } from '../../orders';
import { billingPayments } from '../db/schema';
import type { growKeys } from '../settings';
import type { CheckoutRequest, PaymentEvent, PaymentProvider } from './provider';

export const growContact = z.object({
  fullName: z
    .string()
    .trim()
    .min(3)
    .max(120)
    .regex(/^\S+(?:\s+\S+)+$/u),
  phone: z
    .string()
    .trim()
    .regex(/^05\d{8}$/),
});
const identifier = z.union([z.string().min(1).max(200), z.int().nonnegative()]).transform(String);
const transaction = z
  .object({
    transactionId: identifier,
    transactionToken: identifier,
    statusCode: identifier,
    sum: z.union([z.string(), z.number()]).transform(String),
  })
  .catchall(z.unknown());
const processInfo = z.object({
  processId: identifier,
  processToken: identifier,
  transactions: z.array(transaction),
});
type Transaction = z.infer<typeof transaction>;
const proof = (id: string) =>
  createHmac('sha256', bootstrap().SECRET_KEY)
    .update('grow-notification:v1:' + id)
    .digest('hex');
const amount = (row: Transaction) => minorUnits(row.sum.replace(/^-/u, ''), 'ILS');
const approveFields = [
  'transactionId',
  'transactionToken',
  'transactionTypeId',
  'paymentType',
  'sum',
  'firstPaymentSum',
  'periodicalPaymentSum',
  'paymentsNum',
  'allPaymentsNum',
  'paymentDate',
  'asmachta',
  'description',
  'fullName',
  'payerPhone',
  'payerEmail',
  'cardSuffix',
  'cardType',
  'cardTypeCode',
  'cardBrand',
  'cardBrandCode',
  'cardExp',
];
const sessionId = (value: string) => 'grow-' + value;

export class GrowProvider implements PaymentProvider {
  readonly testMode: boolean;
  private readonly origin: string;
  constructor(private readonly keys: z.infer<typeof growKeys>) {
    this.testMode = keys.sandbox;
    this.origin = keys.sandbox ? 'https://sandbox.meshulam.co.il' : 'https://secure.meshulam.co.il';
    if (keys.userId === 'courses_grow_fixture') {
      const url = new URL(process.env.COURSES_TEST_GROW_ORIGIN ?? 'https://invalid.test');
      if (
        !keys.sandbox ||
        url.protocol !== 'http:' ||
        !['localhost', '127.0.0.1', 'grow-fixture'].includes(url.hostname)
      )
        throw new CommerceError(503, 'payments_not_configured');
      this.origin = url.origin;
    }
  }
  private async request(method: string, fields: Record<string, string>) {
    const body = new FormData();
    for (const [key, value] of Object.entries({
      userId: this.keys.userId,
      pageCode: this.keys.pageCode,
      ...fields,
    }))
      body.set(key, value);
    const result = await fetch(this.origin + '/api/light/server/1.0/' + method, {
      method: 'POST',
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });
    if (!result.ok) throw new CommerceError(502, 'provider_unavailable');
    const reply = z
      .object({ status: identifier, data: z.unknown(), err: z.unknown().optional() })
      .parse(await result.json());
    if (reply.status !== '1')
      throw new CommerceError(
        502,
        method === 'refundTransaction' ? 'refund_failed' : 'provider_unavailable',
      );
    return reply.data;
  }
  async check(contact?: CheckoutRequest['growContact']) {
    if (!contact) throw new CommerceError(400, 'grow_contact_required');
    // Grow has no merchant ping. An unopened hosted checkout verifies both merchant identifiers without charging.
    await this.checkout({
      orderId: randomUUID(),
      locale: 'en',
      email: '',
      currency: 'ILS',
      amountMinor: 100,
      title: 'Grow',
      createdAt: new Date(),
      growContact: contact,
    });
    return true;
  }
  async checkout(order: CheckoutRequest) {
    if (!order.growContact || order.currency !== 'ILS')
      throw new CommerceError(400, 'grow_contact_required');
    const page = new URL('/' + order.locale + '/checkout/' + order.orderId, bootstrap().APP_URL);
    const notify = new URL('/api/billing/grow/webhook', bootstrap().APP_URL);
    notify.searchParams.set('order', order.orderId);
    notify.searchParams.set('proof', proof(order.orderId));
    const data = z.object({ processId: identifier, processToken: identifier, url: z.url() }).parse(
      await this.request('createPaymentProcess', {
        chargeType: '1',
        paymentNum: '1',
        sum: (order.amountMinor / 100).toFixed(2),
        description: order.title,
        successUrl: page.href + '?return=success',
        cancelUrl: page.href + '?return=cancel',
        notifyUrl: notify.href,
        'pageField[fullName]': order.growContact.fullName,
        'pageField[phone]': order.growContact.phone,
        'pageField[email]': order.email,
        cField1: order.orderId.replaceAll('-', ''),
      }),
    );
    if (new URL(data.url).protocol !== 'https:')
      throw new CommerceError(502, 'provider_unavailable');
    return { id: sessionId(data.processId), url: data.url, processToken: data.processToken };
  }
  private async state(orderId: string) {
    const [stored] = await db()
      .select({
        id: billingPayments.sessionId,
        token: billingPayments.growProcessToken,
        mode: billingPayments.testMode,
        provider: billingPayments.provider,
        intent: billingPayments.intentId,
      })
      .from(billingPayments)
      .where(eq(billingPayments.orderId, orderId));
    if (!stored?.id || !stored.token || stored.provider !== 'grow' || stored.mode !== this.testMode)
      throw new CommerceError(409, 'provider_reference_mismatch');
    const token = z.string().parse(unseal('grow-process:' + orderId, stored.token));
    const process = processInfo.parse(
      await this.request('getPaymentProcessInfo', {
        processId: stored.id.slice(5),
        processToken: token,
      }),
    );
    if (sessionId(process.processId) !== stored.id || process.processToken !== token)
      throw new CommerceError(409, 'provider_reference_mismatch');
    const unique = new Map(process.transactions.map((row) => [row.transactionId, row]));
    const rows = [...unique.values()];
    const charge =
      rows.find((row) => stored.intent === sessionId(row.transactionId)) ??
      rows.find((row) => ['2', '4'].includes(row.statusCode));
    const credits = rows
      .filter((row) => row.statusCode === '6')
      .reduce((sum, row) => sum + amount(row), 0);
    return { process, rows, charge, credits };
  }
  async refund(orderId: string, intentId: string) {
    const { charge, credits } = await this.state(orderId);
    if (!charge || sessionId(charge.transactionId) !== intentId)
      throw new CommerceError(409, 'provider_reference_mismatch');
    const remaining = amount(charge) - credits;
    if (remaining > 0 && charge.statusCode !== '4')
      await this.request('refundTransaction', {
        transactionId: charge.transactionId,
        transactionToken: charge.transactionToken,
        refundSum: (remaining / 100).toFixed(2),
      });
    return 'succeeded' as const;
  }
  async confirmDispute(orderId: string, intentId: string) {
    const { charge } = await this.state(orderId);
    if (!charge || sessionId(charge.transactionId) !== intentId)
      throw new CommerceError(409, 'provider_reference_mismatch');
  }
  async event(payload: Buffer, headers: Headers, url?: URL): Promise<PaymentEvent | null> {
    const orderId = url?.searchParams.get('order'),
      signature = url?.searchParams.get('proof');
    if (
      !orderId ||
      !z.uuid().safeParse(orderId).success ||
      !signature ||
      !/^[0-9a-f]{64}$/.test(signature) ||
      !timingSafeEqual(Buffer.from(signature), Buffer.from(proof(orderId)))
    )
      throw new CommerceError(400, 'invalid_signature');
    let form: FormData;
    try {
      form = await new Response(new Uint8Array(payload), {
        headers: { 'content-type': headers.get('content-type') ?? '' },
      }).formData();
    } catch {
      throw new CommerceError(400, 'invalid_input');
    }
    const field = (key: string) => form.get('data[' + key + ']') ?? form.get(key);
    const { process, rows, charge, credits } = await this.state(orderId);
    const observed = rows.find(
      (r) =>
        r.transactionId === field('transactionId') &&
        r.transactionToken === field('transactionToken'),
    );
    if (!observed) throw new CommerceError(409, 'provider_reference_mismatch');
    const base = {
      orderId,
      sessionId: sessionId(process.processId),
      at: new Date(),
      currency: 'ILS',
    };
    if (!charge) {
      if (observed.statusCode !== '9') return null;
      return {
        ...base,
        id: 'grow:decline:' + observed.transactionId,
        kind: 'grow.declined',
        intentId: null,
        action: 'cancelled',
      };
    }
    const reversed = charge.statusCode === '4' ? amount(charge) : Math.min(credits, amount(charge));
    const action = reversed ? 'refunded' : 'paid';
    const event: PaymentEvent = {
      ...base,
      id: ['grow', process.processId, charge.transactionId, action, reversed].join(':'),
      kind: 'grow.' + action,
      intentId: sessionId(charge.transactionId),
      action,
      amountMinor: amount(charge),
      reversedMinor: reversed,
    };
    // Acknowledge only after our transaction commits. Forward only fields from Grow's authenticated inquiry.
    if (observed.statusCode === '2')
      event.acknowledge = async () => {
        const fields: Record<string, string> = {
          processId: process.processId,
          processToken: process.processToken,
        };
        for (const key of approveFields) {
          const value = observed[key];
          if (typeof value === 'string' || typeof value === 'number') fields[key] = String(value);
        }
        await this.request('approveTransaction', fields);
      };
    return event;
  }
}
