import { bootstrap } from '../../../platform/settings/bootstrap';
import { seal } from '../../../platform/settings/crypto';
import { messages } from '../../../platform/i18n/messages.gen';
const escape = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
export function broadcastMessage(
  c: { locale: string; subject: string; body: string },
  recipient: { id: string; email: string },
) {
  const lang = Object.hasOwn(messages, c.locale) ? (c.locale as keyof typeof messages) : 'en';
  const action = messages[lang].broadcasts.unsubscribe;
  const link = new URL('/' + lang + '/unsubscribe', bootstrap().APP_URL);
  link.searchParams.set('token', seal('broadcasts.unsubscribe', recipient.id));
  const direction = /^(ar|he|fa|ur)(-|$)/.test(lang) ? 'rtl' : 'ltr';
  return {
    to: recipient.email,
    subject: c.subject,
    text: c.body + '\n\n' + action + ': ' + link.href,
    html:
      '<html lang="' +
      lang +
      '" dir="' +
      direction +
      '"><body><h1>' +
      escape(c.subject) +
      '</h1><p>' +
      escape(c.body).replaceAll('\n', '<br>') +
      '</p><a href="' +
      escape(link.href) +
      '">' +
      escape(action) +
      '</a></body></html>',
  };
}
