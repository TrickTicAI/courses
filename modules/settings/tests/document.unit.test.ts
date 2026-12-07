import { expect, it } from 'vitest';
import { fromEditor, toEditor, type LegalDocument } from '../document';

const doc: LegalDocument = [
  { type: 'heading', spans: [{ text: 'Terms' }] },
  { type: 'paragraph', spans: [{ text: 'Read ' }, { text: 'carefully', bold: true }, { text: ' and see ' }, { text: 'this', href: 'https://example.test/x' }] },
  { type: 'bullet', spans: [{ text: 'One', italic: true }] },
  { type: 'bullet', spans: [{ text: 'Two' }] },
  { type: 'paragraph', spans: [{ text: 'סוף' }] },
];

it('round-trips a legal document through the editor format', () => {
  const editor = toEditor(doc);
  expect(editor.content?.filter((n) => n.type === 'bulletList')).toHaveLength(1);
  expect(fromEditor(editor)).toEqual(doc);
});

it('drops unsafe links and empty trailing paragraphs', () => {
  const result = fromEditor({
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'x', marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }] }] },
      { type: 'paragraph' },
    ],
  });
  expect(result).toEqual([{ type: 'paragraph', spans: [{ text: 'x' }] }]);
});
