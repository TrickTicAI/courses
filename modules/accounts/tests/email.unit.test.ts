import { describe, expect, it } from 'vitest';
import { render, message } from '../emails';
describe.each(['en', 'he'] as const)('account messages in %s', (locale) => {
  it.each(message.shape.template.options)(
    'renders %s with a plain part and correct direction',
    (template) => {
      const url = 'https://example.test/account?x=1&y=2';
      const mail = render({ to: 'test@example.test', template, url, locale });
      expect(mail.text).toContain(url);
      expect(mail.text).toContain(mail.subject);
      expect(mail.html).toContain(
        'lang="' + locale + '" dir="' + (locale === 'he' ? 'rtl' : 'ltr') + '"',
      );
      expect(mail.html).toContain('?x=1&amp;y=2');
      expect(/[א-ת]/.test(mail.subject)).toBe(locale === 'he');
    },
  );
});
