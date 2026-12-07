import { direction } from '../../../platform/i18n/locales';
import { z } from 'zod';
import { sendRenderedEmail } from '../../../platform/email';
import { enqueue } from '../../../platform/jobs';
import { getSetting } from '../../../platform/settings';
import { bootstrap } from '../../../platform/settings/bootstrap';
import { seal } from '../../../platform/settings/crypto';
import { ApiProblem } from '../../../platform/http/router';
import type { Transaction } from '../../../platform/db';
import { locale, type Locale } from '../server/model';
import { messages } from '../../../platform/i18n/messages.gen';
export const message = z.object({
  template: z.enum(['verify', 'invitation', 'reset', 'welcome', 'changed', 'test']),
  locale,
  to: z.email(),
  url: z.url({ protocol: /^https?$/ }),
});
export type Message = z.infer<typeof message>;
export function pageUrl(locale: Locale, path: string) {
  return new URL('/' + locale + path, bootstrap().APP_URL);
}
export function render(input: Message) {
  const { template, locale, to, url } = message.parse(input);
  const { subject, body, action } = messages[locale].accounts.email[template];
  const escape = (s: string) =>
    s
      .replaceAll('&', '&amp;')
      .replaceAll('"', '&quot;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
  return {
    to,
    subject,
    text: subject + '\n\n' + body + '\n' + action + '\n' + url,
    html:
      '<html lang="' +
      locale +
      '" dir="' +
      (direction(locale)) +
      '"><body><h1>' +
      escape(subject) +
      '</h1><p>' +
      escape(body) +
      '</p><a href="' +
      escape(url) +
      '">' +
      escape(action) +
      '</a></body></html>',
  };
}
export async function queueMail(tx: Transaction, input: Message) {
  if (!(await getSetting('email.smtp', tx))) return 'not_configured' as const;
  const id = await enqueue(tx, 'accounts.email', {
    sealed: seal('accounts.email', message.parse(input)),
  });
  if (!id) throw new ApiProblem(503, 'internal_error');
  return 'queued' as const;
}
export async function sendTestMessage(to: string, locale: Locale) {
  const output = render({ to, locale, template: 'test', url: pageUrl(locale, '').href });
  const result = await sendRenderedEmail(output).catch(() => {
    throw new ApiProblem(502, 'smtp_failed');
  });
  if (result.status === 'not_configured') throw new ApiProblem(503, 'email_not_configured');
  return { status: 'sent' } as const;
}
