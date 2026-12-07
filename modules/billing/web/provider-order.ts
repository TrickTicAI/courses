/** The payment providers the owner can connect, each an equal choice on the payments screen. */
export type Provider = 'grow' | 'stripe';

/**
 * Which provider card comes first: Grow for a school that sells in shekels or speaks Hebrew
 * (Grow is the Israeli provider), Stripe for everyone else. Both stay equal choices; only the
 * order changes. Pure, so the rule is unit-tested.
 */
export function providerOrder(school: { currency: string; locale: string }): Provider[] {
  const israeli = school.currency.toUpperCase() === 'ILS' || school.locale.toLowerCase().split('-')[0] === 'he';
  return israeli ? ['grow', 'stripe'] : ['stripe', 'grow'];
}
