import { beforeAll, expect, it } from 'vitest';
import { seal, unseal } from './crypto';

beforeAll(() => {
  process.env.DATABASE_URL ??= 'postgres://unit@127.0.0.1:1/unit';
  process.env.APP_URL ??= 'http://localhost';
  process.env.SECRET_KEY ??= 'unit-test-secret-key-0123456789abcdef';
});

it('seals settings with authenticated encryption bound to the setting name', () => {
  const sealed = seal('payments.stripe', { secretKey: 'sk_test_x' });
  expect(sealed).not.toContain('sk_test_x');
  expect(unseal('payments.stripe', sealed)).toEqual({ secretKey: 'sk_test_x' });
  expect(seal('payments.stripe', 1)).not.toBe(seal('payments.stripe', 1));
  expect(() => unseal('email.smtp', sealed)).toThrow();
});

it('rejects tampered, truncated and malformed values', () => {
  const [iv, tag, data] = seal('auth.google', { clientSecret: 'x' }).split('.');
  const flip = (s: string) => {
    const b = Buffer.from(s, 'base64url');
    b[0] ^= 1;
    return b.toString('base64url');
  };
  expect(() => unseal('auth.google', [iv, tag, flip(data)].join('.'))).toThrow();
  expect(() => unseal('auth.google', [iv, flip(tag), data].join('.'))).toThrow();
  const short = Buffer.from(tag, 'base64url').subarray(0, 4).toString('base64url');
  expect(() => unseal('auth.google', [iv, short, data].join('.'))).toThrow('Malformed');
  expect(() => unseal('auth.google', [iv, tag].join('.'))).toThrow('Malformed');
});
