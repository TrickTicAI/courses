import { type PDFDocument } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import bidiFactory from 'bidi-js';
import fontData from './font.json';
const bidi = bidiFactory();
// Resolve visual order by grapheme. Keep combining marks with their base letter.
export function visualText(text: string, direction: 'ltr' | 'rtl') {
  const levels = bidi.getEmbeddingLevels(text, direction),
    mirror = bidi.getMirroredCharactersMap(text, levels.levels);
  const graphemes = new Map<number, { segment: string; index: number }>();
  for (const g of new Intl.Segmenter().segment(text))
    for (let i = g.index; i < g.index + g.segment.length; i++) graphemes.set(i, g);
  const seen = new Set<number>(),
    result = [];
  for (const i of bidi.getReorderedIndices(text, levels)) {
    const g = graphemes.get(i)!;
    if (!seen.has(g.index)) {
      seen.add(g.index);
      result.push(mirror.get(g.index) ?? g.segment);
    }
  }
  return result;
}
export async function embedDocumentFont(pdf: PDFDocument) {
  pdf.registerFontkit(fontkit);
  return pdf.embedFont(Buffer.from(fontData, 'base64'), { subset: true });
}
