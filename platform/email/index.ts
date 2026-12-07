import { direction } from '../i18n/locales';
import { messages } from '../i18n/messages.gen';
import { interfaceLanguage } from '../i18n/schema';
import nodemailer from 'nodemailer';
import { getSetting, setSetting } from '../settings';
import { z } from 'zod';
export const emailMessage = z.object({
  to: z.email(),
  locale: interfaceLanguage,
  template: z.enum(['verify', 'reset']),
  url: z.url({ protocol: /^https?$/ }),
});
export type EmailMessage = z.infer<typeof emailMessage>;
const copy = {
  en: { verify: 'Verify your email address', reset: 'Reset your password' },
  he: { verify: 'אימות כתובת הדוא״ל', reset: 'איפוס הסיסמה' },
};
export function renderEmail(message: EmailMessage) {
  const { to, url, locale, template } = emailMessage.parse(message);
  const subject = locale === 'en' || locale === 'he' ? copy[locale][template] : messages[locale].accounts.email[template].subject;
  const href = url
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
  return {
    to,
    subject,
    text: subject + '\n\n' + url,
    html: `<html lang="${locale}" dir="${direction(locale)}"><body><a href="${href}">${subject}</a></body></html>`,
  };
}
export type RenderedEmail = ReturnType<typeof renderEmail>;

async function deliver(
  render: () => RenderedEmail,
): Promise<{ status: 'sent' } | { status: 'not_configured' }> {
  const smtp = await getSetting('email.smtp');
  if (!smtp) return { status: 'not_configured' };
  const transport = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.tls === 'implicit',
    requireTLS: smtp.tls === 'starttls',
    auth: smtp.auth,
  });
  try {
    await transport.sendMail({ from: smtp.from, ...render() });
  } catch (error) {
    await setSetting('system.mail', { ok: false, at: Date.now() }).catch(() => {});
    throw error;
  }
  await setSetting('system.mail', { ok: true, at: Date.now() }).catch(() => {});
  return { status: 'sent' };
}

export function sendRenderedEmail(message: RenderedEmail) {
  return deliver(() => message);
}

export function sendEmail(message: EmailMessage) {
  return deliver(() => renderEmail(message));
}
