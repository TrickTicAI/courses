import { direction } from '../../../platform/i18n/locales';
import { localized, type TextCopy, type Locale } from '../server/content';
import type { NoticeType } from '../db/schema';
import { messages } from '../../../platform/i18n/messages.gen';
const escape = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
export function renderNotificationEmail(
  to: string,
  type: NoticeType,
  titles: TextCopy,
  locale: Locale,
) {
  const subject = messages[locale].courses[type],
    body = localized(titles, locale, locale) ?? '';
  return {
    to,
    subject,
    text: subject + '\n\n' + body,
    html:
      '<html lang="' +
      locale +
      '" dir="' +
      (direction(locale)) +
      '"><body><h1>' +
      escape(subject) +
      '</h1><p>' +
      escape(body) +
      '</p></body></html>',
  };
}
