import { direction } from '../../../platform/i18n/locales';
import { interfaceLanguage } from '../../../platform/i18n/schema';
import { z } from 'zod';
import { messages } from '../../../platform/i18n/messages.gen';
export const messageSchema = z.object({
  template: z.enum(['receipt', 'confirmation', 'granted', 'revoked', 'recovery']),
  locale: interfaceLanguage,
  to: z.email(),
  title: z.string(),
  orderId: z.uuid().optional(),
  amountMinor: z.int().optional(),
  currency: z.string().optional(),
  taxMinor: z.int().optional(),
  claimUrl: z.url().optional(),
  unsubscribeUrl: z.url().optional(),
  expiresAt: z.iso.datetime().optional(),
});
export type BillingMessage = z.infer<typeof messageSchema>;
const escape = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
export function renderBillingMail(m: BillingMessage) {
  const copy = messages[m.locale].billing.mail;
  const subject = copy[m.template],
    lines = [copy.course + ' · ' + m.title];
  if (m.orderId) lines.push(copy.order + ' · ' + m.orderId);
  if (m.amountMinor !== undefined && m.currency) {
    const format = new Intl.NumberFormat(m.locale, { style: 'currency', currency: m.currency });
    if (m.taxMinor !== undefined) {
      const labels = messages[m.locale].billing.document;
      const divisor = 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2);
      lines.push(
        labels.net + ' · ' + format.format((m.amountMinor - m.taxMinor) / divisor),
        labels.tax + ' · ' + format.format(m.taxMinor / divisor),
      );
    }
    lines.push(
      copy.amount +
        ' · ' +
        format.format(m.amountMinor / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2)),
    );
  }
  if (m.expiresAt)
    lines.push(
      copy.expires +
        ' · ' +
        new Intl.DateTimeFormat(m.locale, { dateStyle: 'long', timeZone: 'UTC' }).format(
          new Date(m.expiresAt),
        ),
    );
  const action = m.template === 'recovery' ? copy.resume : copy.claim;
  const unsubscribe = m.unsubscribeUrl
    ? '<p><a href="' + escape(m.unsubscribeUrl) + '">' + escape(copy.unsubscribe) + '</a></p>'
    : '';
  const link = m.claimUrl
    ? '<p><a href="' + escape(m.claimUrl) + '">' + escape(action) + '</a></p>'
    : '';
  return {
    to: m.to,
    subject,
    text: [
      subject,
      ...lines,
      ...(m.claimUrl ? [action, m.claimUrl] : []),
      ...(m.unsubscribeUrl ? [copy.unsubscribe, m.unsubscribeUrl] : []),
    ].join('\n'),
    html: `<html lang="${m.locale}" dir="${direction(m.locale)}"><body><h1>${escape(subject)}</h1>${lines.map((l) => '<p>' + escape(l) + '</p>').join('')}${link}${unsubscribe}</body></html>`,
  };
}
