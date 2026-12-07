import { type InterfaceLocale } from '../../../platform/i18n/locales';
/* Same helpers as modules/billing/web/format.ts: modules share code only through public indexes, which are server-side. */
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

/** Money rounded to whole units for a figure card ($1,732), so the number never crowds its label. */
export function wholeMoney(locale: Locale, minor: number, currency: string) {
  return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 0 }).format(
    Math.round(minor / 10 ** fractionDigits(currency)),
  );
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

/** The instant a calendar day starts in an IANA time zone (UTC for an unknown zone). */
export function zonedDayStart(day: string, timeZone: string | undefined, addDays = 0) {
  const utc = new Date(utcDay(day, addDays)).getTime();
  let zone = 'UTC';
  try {
    if (timeZone) zone = new Intl.DateTimeFormat('en', { timeZone }).resolvedOptions().timeZone;
  } catch {
    zone = 'UTC';
  }
  const offset = (at: number) => {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-US', {
        timeZone: zone,
        hourCycle: 'h23',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        second: 'numeric',
      })
        .formatToParts(at)
        .map((part) => [part.type, Number(part.value)]),
    );
    return (
      Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) - at
    );
  };
  // Two passes settle the offset across a daylight-saving change at midnight.
  const first = utc - offset(utc);
  return new Date(utc - offset(first)).toISOString();
}
