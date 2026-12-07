import { interfaceLanguage } from '../../platform/i18n/schema';
import { z } from '@hono/zod-openapi';
import { json, router } from '../../platform/http/router';

export const localeSchema = interfaceLanguage;
const currencies = new Set(Intl.supportedValuesOf('currency'));
export const currencySchema = z
  .string()
  .regex(/^[A-Z]{3}$/)
  .refine((code) => currencies.has(code));
export type Currency = z.infer<typeof currencySchema>;
export const majorAmount = z.string().regex(/^(0|[1-9]\d{0,7})(\.\d{1,3})?$/);
export function minorUnits(amount: string, currency: Currency) {
  const [whole, fraction = ''] = amount.split('.');
  const digits =
    new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
      .maximumFractionDigits ?? 2;
  if (digits > 3 || fraction.length > digits) throw new CommerceError(400, 'invalid_amount');
  const value = Number(whole + fraction.padEnd(digits, '0'));
  if (value > 99_999_999) throw new CommerceError(400, 'invalid_amount');
  return value;
}
export const orderStatusSchema = z.enum(['pending', 'paid', 'cancelled', 'refunded', 'disputed']);
export class CommerceError extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409 | 413 | 502 | 503,
    readonly code: string,
  ) {
    super(code);
  }
}
export function commerceRouter() {
  const app = router();
  app.onError((err, c) => {
    if (!(err instanceof CommerceError)) throw err;
    return c.json({ error: { code: err.code, requestId: c.get('requestId') } }, err.status);
  });
  return app;
}
const error = json(
  z.object({ error: z.object({ code: z.string(), requestId: z.string() }) }),
  'Error code and request ID',
);
export const errors = {
  400: error,
  401: error,
  403: error,
  404: error,
  409: error,
  413: error,
  502: error,
  503: error,
};
export const body = <S extends z.ZodType>(schema: S) => ({
  required: true,
  content: { 'application/json': { schema } },
});
export const dateFilters = z.object({
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
  courseId: z.uuid().optional(),
});
export function validatePeriod(from?: string, to?: string) {
  if (from && to && new Date(from) >= new Date(to)) throw new CommerceError(400, 'invalid_period');
}
export async function listOrders(
  ...args: Parameters<typeof import('./server/service').listOrders>
) {
  return (await import('./server/service')).listOrders(...args);
}
export async function detail(id: string) {
  return (await import('./server/service')).detail(id);
}

export const orderView = z.object({
  kind: z.enum(['course', 'bundle', 'membership', 'instalment']),
  netMinor: z.int(),
  taxMinor: z.int(),
  keepAccess: z.boolean().nullable(),
  id: z.uuid(),
  courseId: z.uuid(),
  title: z.string(),
  userId: z.string().nullable(),
  name: z.string().nullable(),
  email: z.string(),
  amountMinor: z.int(),
  originalMinor: z.int(),
  reversedMinor: z.int(),
  currency: z.string(),
  coupon: z.string().nullable(),
  status: orderStatusSchema,
  createdAt: z.iso.datetime(),
});
export const orderDetail = orderView.extend({
  events: z.array(
    z.object({
      id: z.string(),
      kind: z.string(),
      status: z.string(),
      at: z.iso.datetime(),
    }),
  ),
});
