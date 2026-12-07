import { expect, it } from 'vitest';
import { minorUnits } from '../../orders';
import { renderBillingMail } from '../emails';
it('accepts exact decimal amounts and zero-decimal yen', () => {
  expect(minorUnits('19.09', 'ILS')).toBe(1909);
  expect(minorUnits('19.9', 'EUR')).toBe(1990);
  expect(minorUnits('19', 'JPY')).toBe(19);
  expect(() => minorUnits('19.1', 'JPY')).toThrow('invalid_amount');
  expect(() => minorUnits('99999999', 'USD')).toThrow('invalid_amount');
});
it.each(['en', 'he'] as const)('renders each localized multipart template in %s', (locale) => {
  for (const template of ['receipt', 'confirmation', 'granted', 'revoked'] as const) {
    const mail = renderBillingMail({
      locale,
      template,
      to: 'buyer@example.test',
      title: 'A < B',
      amountMinor: 1349,
      currency: 'ILS',
    });
    expect(mail.text).toContain('A < B');
    expect(mail.html).toContain('A &lt; B');
    expect(mail.html).toContain('dir="' + (locale === 'he' ? 'rtl' : 'ltr') + '"');
    expect(mail.subject).toMatch(locale === 'he' ? /[א-ת]/ : /[A-Z]/);
  }
});

it('rounds a manual inclusive rate once in the smallest currency unit', async () => {
  const { quoteTax } = await import('../server/tax');
  expect(quoteTax(1180, { rateBps: 1800, taxBehavior: 'inclusive', taxMode: 'manual' })).toEqual({
    netMinor: 1000,
    taxMinor: 180,
    totalMinor: 1180,
  });
  expect(quoteTax(3, { rateBps: 2000, taxBehavior: 'exclusive', taxMode: 'manual' })).toEqual({
    netMinor: 3,
    taxMinor: 1,
    totalMinor: 4,
  });
});
