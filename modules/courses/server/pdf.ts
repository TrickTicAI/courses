import { PDFDocument, rgb } from 'pdf-lib';
import { embedDocumentFont, visualText } from '../../../platform/pdf';
export { visualText } from '../../../platform/pdf';
import { direction } from '../../../platform/i18n/locales';
import { messages } from '../../../platform/i18n/messages.gen';
import type { certificates } from '../db/schema';
import { bootstrap } from '../../../platform/settings/bootstrap';
export async function renderCertificate(row: typeof certificates.$inferSelect) {
  const pdf = await PDFDocument.create();
  const font = await embedDocumentFont(pdf);
  const page = pdf.addPage([842, 595]),
    copy = messages[row.locale].courses,
    rtl = direction(row.locale) === 'rtl';
  pdf.setTitle(copy.certificate + ' — ' + row.course);
  pdf.setLanguage(row.locale);
  pdf.setAuthor(row.school);
  const color = rgb(
    ...([1, 3, 5].map((i) => parseInt(row.color.slice(i, i + 2), 16) / 255) as [
      number,
      number,
      number,
    ]),
  );
  page.drawRectangle({ x: 20, y: 20, width: 802, height: 555, borderColor: color, borderWidth: 3 });
  const line = (
    value: string,
    y: number,
    maxSize: number,
    direction: 'ltr' | 'rtl' = rtl ? 'rtl' : 'ltr',
  ) => {
    const chars = visualText(value.replace(/[\r\n\t]+/g, ' '), direction);
    const width = chars.reduce((n, ch) => n + font.widthOfTextAtSize(ch, 1), 0);
    const maxWidth = 730,
      size = Math.min(maxSize, maxWidth / Math.max(width, 1));
    let x = rtl ? 786 - width * size : 56;
    for (const ch of chars) {
      page.drawText(ch, { x, y, size, font, color });
      x += font.widthOfTextAtSize(ch, size);
    }
  };
  line(row.school, 516, 24);
  line(copy.certificate, 434, 42);
  line(copy.awarded, 367, 17);
  line(row.learner, 318, 32);
  line(copy.completed, 263, 17);
  line(row.course, 219, 30);
  line(
    copy.issued +
      ' · ' +
      new Intl.DateTimeFormat(row.locale, { dateStyle: 'long', timeZone: 'UTC' }).format(
        row.createdAt,
      ),
    136,
    16,
  );
  line(copy.verify, 92, 14);
  line(new URL('/' + row.locale + '/verify/' + row.id, bootstrap().APP_URL).href, 62, 12, 'ltr');
  return pdf.save();
}
