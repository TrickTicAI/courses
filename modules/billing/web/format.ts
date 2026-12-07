import { type InterfaceLocale } from '../../../platform/i18n/locales';
/** Formatting shared by the selling screens. Pure: safe on the server and in the browser. */
export type Locale = InterfaceLocale;

export function fractionDigits(currency: string) {
  return (
    new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
      .maximumFractionDigits ?? 2
  );
}

/** Minor units (agorot, cents) in the currency's own format for the locale. */
export function money(locale: Locale, minor: number, currency: string) {
  const digits = fractionDigits(currency);
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: minor % 10 ** digits === 0 ? 0 : digits,
    maximumFractionDigits: digits,
  }).format(minor / 10 ** digits);
}

/** Minor units back to the major-unit decimal string the API accepts ("49.9"). */
export function majorString(minor: number, currency: string) {
  const digits = fractionDigits(currency);
  if (!digits) return String(minor);
  const whole = Math.trunc(minor / 10 ** digits);
  const fraction = String(minor % 10 ** digits)
    .padStart(digits, '0')
    .replace(/0+$/, '');
  return fraction ? whole + '.' + fraction : String(whole);
}

export function dateTime(locale: Locale, iso: string | Date) {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(iso),
  );
}

export function date(locale: Locale, iso: string | Date) {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(iso));
}

export function percent(locale: Locale, fraction: number) {
  return new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(
    fraction,
  );
}

export function count(locale: Locale, value: number) {
  return new Intl.NumberFormat(locale).format(value);
}

/** The currencies offered in price and coupon forms; the school's own currency is always first. */
export const commonCurrencies = ['ILS', 'USD', 'EUR', 'GBP', 'CAD', 'AUD', 'CHF', 'JPY'];

/** A local calendar day (from a date input) as an ISO instant at that day's start in the browser's zone. */
export function dayStart(day: string, addDays = 0) {
  const at = new Date(day + 'T00:00:00');
  at.setDate(at.getDate() + addDays);
  return at.toISOString();
}

/** Server-side form of dayStart for a fixed UTC day boundary (analytics and order filters). */
export function utcDay(day: string, addDays = 0) {
  const at = new Date(day + 'T00:00:00Z');
  at.setUTCDate(at.getUTCDate() + addDays);
  return at.toISOString();
}

export function isDay(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !isNaN(Date.parse(value));
}

/** The API error code of a failed response ('internal_error' when the body has none). */
export async function errorCode(response: Response) {
  try {
    const body = (await response.json()) as { error?: { code?: string } };
    return body.error?.code ?? 'internal_error';
  } catch {
    return 'internal_error';
  }
}

/** Localized text for an error code; codes without their own message use the generic one. */
export function errorText(t: { (key: string): string; has(key: string): boolean }, code: string) {
  return t.has(code) ? t(code) : t('internal_error');
}

/** A version 4 UUID. crypto.randomUUID exists only on HTTPS and localhost; schools may run on plain HTTP. */
export function uuid() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}
