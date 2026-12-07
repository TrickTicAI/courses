import { describe, expect, it } from 'vitest';
import { providerOrder } from '../web/provider-order';

describe('payment provider order', () => {
  it('puts Grow first for a school selling in shekels', () => {
    expect(providerOrder({ currency: 'ILS', locale: 'en' })).toEqual(['grow', 'stripe']);
    expect(providerOrder({ currency: 'ils', locale: 'fr' })).toEqual(['grow', 'stripe']);
  });
  it('puts Grow first for a school whose main language is Hebrew', () => {
    expect(providerOrder({ currency: 'USD', locale: 'he' })).toEqual(['grow', 'stripe']);
    expect(providerOrder({ currency: 'EUR', locale: 'he-IL' })).toEqual(['grow', 'stripe']);
  });
  it('puts Stripe first everywhere else', () => {
    expect(providerOrder({ currency: 'USD', locale: 'en' })).toEqual(['stripe', 'grow']);
    expect(providerOrder({ currency: 'EUR', locale: 'de' })).toEqual(['stripe', 'grow']);
  });
  it('always offers both providers', () => {
    for (const school of [{ currency: 'ILS', locale: 'he' }, { currency: 'GBP', locale: 'en' }])
      expect([...providerOrder(school)].sort()).toEqual(['grow', 'stripe']);
  });
});
