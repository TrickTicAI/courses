import { CommerceError } from '../../orders';
type Policy = {
  taxMode: 'manual' | 'stripe';
  taxBehavior: 'inclusive' | 'exclusive';
  rateBps: number;
};
export function quoteTax(amountMinor: number, policy: Policy) {
  const inclusive = policy.taxBehavior === 'inclusive';
  const taxMinor =
    policy.taxMode === 'manual'
      ? Math.round((amountMinor * policy.rateBps) / (inclusive ? 10000 + policy.rateBps : 10000))
      : 0;
  const totalMinor = inclusive ? amountMinor : amountMinor + taxMinor;
  if (totalMinor > 99_999_999) throw new CommerceError(400, 'invalid_amount');
  return { netMinor: totalMinor - taxMinor, taxMinor, totalMinor };
}

export type BillingAddress = {
  country: string;
  postal_code: string;
  line1: string;
  city: string;
  state?: string;
};
export async function externalTax(
  amount: number,
  currency: string,
  reference: string,
  policy: Policy,
  address: BillingAddress | undefined,
) {
  if (!address) throw new CommerceError(400, 'billing_address_required');
  const { stripeBilling, providerCall } = await import('./provider');
  const client = (await stripeBilling()).client;
  const factor = ['ISK', 'UGX'].includes(currency) ? 100 : 1;
  const calc = await providerCall(() =>
    client.tax.calculations.create({
      currency: currency.toLowerCase(),
      customer_details: { address_source: 'billing', address },
      line_items: [{ amount: amount * factor, reference, tax_behavior: policy.taxBehavior }],
    }),
  );
  const totalMinor = calc.amount_total / factor,
    taxMinor = (calc.tax_amount_exclusive + calc.tax_amount_inclusive) / factor;
  if (
    !Number.isSafeInteger(totalMinor) ||
    totalMinor > 99_999_999 ||
    !Number.isSafeInteger(taxMinor)
  )
    throw new CommerceError(400, 'invalid_amount');
  return { netMinor: totalMinor - taxMinor, taxMinor, totalMinor };
}
