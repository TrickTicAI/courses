import { direction } from '../../../platform/i18n/locales';
import { messages } from '../../../platform/i18n/messages.gen';
import { PDFDocument } from 'pdf-lib';
import { embedDocumentFont, visualText } from '../../../platform/pdf';
import type { billingDocuments } from '../db/schema';
export async function invoicePdf(doc: typeof billingDocuments.$inferSelect) {
  const pdf = await PDFDocument.create(),
    font = await embedDocumentFont(pdf);
  const page = pdf.addPage([595, 842]),
    rtl = direction(doc.locale) === 'rtl',
    copy = messages[doc.locale].billing.document;
  const money = new Intl.NumberFormat(doc.locale, { style: 'currency', currency: doc.currency });
  const value = (n: number) =>
    money.format(n / 10 ** (money.resolvedOptions().maximumFractionDigits ?? 2));
  const title = copy[doc.kind] + ' ' + doc.number;
  pdf.setLanguage(doc.locale);
  pdf.setTitle(title);
  pdf.setAuthor(doc.sellerName);
  let y = 778;
  function line(text: string, size = 14) {
    const chars = visualText(text.replace(/[\r\n\t]+/g, ' '), rtl ? 'rtl' : 'ltr');
    const width = chars.reduce((sum, ch) => sum + font.widthOfTextAtSize(ch, 1), 0);
    size = Math.min(size, 495 / Math.max(width, 1));
    let x = rtl ? 545 - width * size : 50;
    for (const ch of chars) {
      page.drawText(ch, { x, y, size, font });
      x += font.widthOfTextAtSize(ch, size);
    }
    y -= 30;
  }
  line(title, 26);
  line(
    new Intl.DateTimeFormat(doc.locale, { dateStyle: 'long', timeZone: 'UTC' }).format(
      doc.issuedAt,
    ),
  );
  if (doc.invoiceNumber) line(copy.original + ' ' + doc.invoiceNumber);
  line(doc.sellerName, 19);
  if (doc.sellerAddress)
    for (const part of doc.sellerAddress.split(/\r?\n/).slice(0, 5)) line(part);
  if (doc.sellerTaxId) line(copy.taxId + ' ' + doc.sellerTaxId);
  line(copy.buyer + ' ' + doc.buyer);
  line(doc.title, 18);
  line(copy.net + ' ' + value(doc.netMinor));
  line(copy.tax + ' ' + value(doc.taxMinor));
  line(copy.total + ' ' + value(doc.totalMinor), 19);
  return pdf.save();
}
