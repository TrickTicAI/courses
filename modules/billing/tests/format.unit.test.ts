import { describe, expect, it } from 'vitest';
import { z } from '@hono/zod-openapi';
import { majorString, money, uuid } from '../web/format';

describe('selling screen money formatting', () => {
  it('formats minor units in the currency for each locale', () => {
    expect(money('en', 4990, 'ILS')).toBe('₪49.90');
    expect(money('en', 5000, 'USD')).toBe('$50');
    expect(money('en', 1500, 'JPY')).toBe('¥1,500');
    expect(money('he', 3992, 'ILS')).toMatch(/39\.92/);
  });
  it('turns minor units back into the decimal the price API accepts', () => {
    expect(majorString(4990, 'ILS')).toBe('49.9');
    expect(majorString(5000, 'USD')).toBe('50');
    expect(majorString(5, 'EUR')).toBe('0.05');
    expect(majorString(1500, 'JPY')).toBe('1500');
    expect(majorString(0, 'ILS')).toBe('0');
  });
});

describe('checkout request keys', () => {
  it('are version 4 UUIDs the checkout API accepts, without crypto.randomUUID', () => {
    const keys = new Set(Array.from({ length: 50 }, uuid));
    expect(keys.size).toBe(50);
    for (const key of keys) {
      expect(z.uuid().safeParse(key).success).toBe(true);
      expect(key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    }
  });
});
