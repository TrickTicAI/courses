/** The legal pages' rich text: blocks of spans, never raw HTML (see API.md). */
export interface Span {
  text: string;
  bold?: boolean;
  italic?: boolean;
  href?: string;
}
export interface Block {
  type: 'paragraph' | 'heading' | 'bullet';
  spans: Span[];
}
export type LegalDocument = Block[];

interface Mark {
  type: string;
  attrs?: Record<string, unknown>;
}
export interface EditorNode {
  type?: string;
  text?: string;
  marks?: Mark[];
  attrs?: Record<string, unknown>;
  content?: EditorNode[];
}

const safeHref = (href: unknown) =>
  typeof href === 'string' && /^https?:\/\//i.test(href) && href.length <= 2048 ? href : undefined;

function spansOf(node: EditorNode): Span[] {
  const spans: Span[] = [];
  for (const child of node.content ?? []) {
    if (child.type === 'hardBreak') {
      spans.push({ text: ' ' });
      continue;
    }
    if (child.type !== 'text' || !child.text) continue;
    const span: Span = { text: child.text };
    for (const mark of child.marks ?? []) {
      if (mark.type === 'bold') span.bold = true;
      if (mark.type === 'italic') span.italic = true;
      if (mark.type === 'link') {
        const href = safeHref(mark.attrs?.href);
        if (href) span.href = href;
      }
    }
    const last = spans.at(-1);
    if (last && last.bold === span.bold && last.italic === span.italic && last.href === span.href) last.text += span.text;
    else spans.push(span);
  }
  return spans.map((s) => ({ ...s, text: s.text.slice(0, 4000) })).slice(0, 64);
}

/** The editor's JSON as a legal document. Unsupported nodes keep their text as paragraphs. */
export function fromEditor(doc: EditorNode): LegalDocument {
  const blocks: Block[] = [];
  const visit = (node: EditorNode) => {
    if (node.type === 'heading') blocks.push({ type: 'heading', spans: spansOf(node) });
    else if (node.type === 'paragraph') blocks.push({ type: 'paragraph', spans: spansOf(node) });
    else if (node.type === 'bulletList' || node.type === 'orderedList')
      for (const item of node.content ?? [])
        for (const part of item.content ?? [])
          if (part.type === 'paragraph') blocks.push({ type: 'bullet', spans: spansOf(part) });
          else visit(part);
    else for (const child of node.content ?? []) visit(child);
  };
  for (const node of doc.content ?? []) visit(node);
  // Drop empty trailing paragraphs the editor keeps for the caret.
  while (blocks.length && !blocks.at(-1)!.spans.some((s) => s.text.trim())) blocks.pop();
  return blocks.slice(0, 150);
}

function textNodes(spans: Span[]): EditorNode[] {
  return spans
    .filter((s) => s.text)
    .map((s) => {
      const marks: Mark[] = [];
      if (s.bold) marks.push({ type: 'bold' });
      if (s.italic) marks.push({ type: 'italic' });
      if (s.href) marks.push({ type: 'link', attrs: { href: s.href } });
      return marks.length ? { type: 'text', text: s.text, marks } : { type: 'text', text: s.text };
    });
}

/** A legal document as the editor's JSON; consecutive bullets form one list. */
export function toEditor(doc: LegalDocument): EditorNode {
  const content: EditorNode[] = [];
  for (const block of doc) {
    const inline = textNodes(block.spans);
    if (block.type === 'bullet') {
      const item = { type: 'listItem', content: [{ type: 'paragraph', content: inline }] };
      const last = content.at(-1);
      if (last?.type === 'bulletList') last.content!.push(item);
      else content.push({ type: 'bulletList', content: [item] });
    } else if (block.type === 'heading') content.push({ type: 'heading', attrs: { level: 2 }, content: inline });
    else content.push({ type: 'paragraph', content: inline });
  }
  return { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] };
}
