import type { Block } from '../../server/content';
import { resolveVideo } from '../../shared/video-url';

export type BlockType = Block['type'];
export const BLOCK_TYPES: BlockType[] = ['paragraph', 'heading', 'list', 'image', 'video', 'link', 'code', 'callout', 'attachment'];

/** A fresh block of a kind. Image and attachment blocks wait for an upload (empty asset). */
export function blankBlock(type: BlockType, id: () => string): Block {
  switch (type) {
    case 'paragraph':
      return { type, text: '' };
    case 'heading':
      return { type, level: 2, text: '' };
    case 'list':
      return { type, ordered: false, items: [''] };
    case 'image':
      return { type, assetId: '', alt: '' };
    case 'link':
      return { type, text: '', url: '' };
    case 'code':
      return { type, code: '', language: '' };
    case 'callout':
      return { type, tone: 'info', text: '' };
    case 'video':
      return { type, id: id(), src: '' };
    case 'attachment':
      return { type, assetId: '', label: '' };
  }
}

const httpsOk = (value: string) => {
  const u = URL.parse(value);
  return !!u && u.protocol === 'https:' && !u.username && !u.password && !/\s/.test(value) && value.length <= 2048;
};

/** Why a block cannot be saved yet, or null. Autosave waits until every block is complete. */
export function blockProblem(block: Block): 'text' | 'url' | 'video' | 'upload' | 'language' | null {
  switch (block.type) {
    case 'heading':
      return block.text.trim() ? null : 'text';
    case 'link':
      if (!block.text.trim()) return 'text';
      return httpsOk(block.url) ? null : 'url';
    case 'video':
      return resolveVideo(block.src) ? null : 'video';
    case 'image':
      return block.assetId ? null : 'upload';
    case 'attachment':
      if (!block.assetId) return 'upload';
      return block.label.trim() ? null : 'text';
    case 'code':
      return /^[a-z0-9+#.-]{0,24}$/i.test(block.language) ? null : 'language';
    default:
      return null;
  }
}

/** Blocks as the server stores them: trimmed headings and labels, empty list lines dropped. */
export function normalize(blocks: Block[]): Block[] {
  return blocks.map((b) => {
    switch (b.type) {
      case 'heading':
        return { ...b, text: b.text.trim() };
      case 'link':
        return { ...b, text: b.text.trim(), url: b.url.trim() };
      case 'attachment':
        return { ...b, label: b.label.trim() };
      case 'video':
        return { ...b, src: resolveVideo(b.src.trim())?.src ?? b.src.trim() };
      case 'list':
        return { ...b, items: b.items.filter((i) => i.trim()) };
      default:
        return b;
    }
  });
}

/**
 * Pasted content as blocks. HTML from another editor or a web page becomes
 * headings, paragraphs, lists, code and links; plain text splits on blank lines.
 * Nothing of the markup itself is kept.
 */
export function pastedBlocks(html: string, text: string): Block[] {
  const out: Block[] = [];
  if (html && typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const walk = (node: Element) => {
      for (const el of Array.from(node.children)) {
        const tag = el.tagName.toLowerCase();
        const content = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
        if (/^h[1-6]$/.test(tag)) {
          if (content) out.push({ type: 'heading', level: Math.min(4, Math.max(2, Number(tag[1]))) as 2 | 3 | 4, text: content.slice(0, 200) });
        } else if (tag === 'ul' || tag === 'ol') {
          const items = Array.from(el.querySelectorAll(':scope > li'))
            .map((li) => (li.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 2000))
            .filter(Boolean)
            .slice(0, 100);
          if (items.length) out.push({ type: 'list', ordered: tag === 'ol', items });
        } else if (tag === 'pre') {
          out.push({ type: 'code', code: (el.textContent ?? '').slice(0, 16000), language: '' });
        } else if (tag === 'p' || tag === 'blockquote') {
          const only = el.children.length === 1 && el.children[0]!.tagName.toLowerCase() === 'a' && el.children[0]!.textContent?.trim() === content;
          const href = only ? (el.children[0] as HTMLAnchorElement).getAttribute('href') ?? '' : '';
          if (only && httpsOk(href)) out.push({ type: 'link', text: content.slice(0, 200), url: href });
          else if (content) out.push({ type: 'paragraph', text: content.slice(0, 16000) });
        } else if (['div', 'section', 'article', 'main', 'body', 'span'].includes(tag)) {
          if (el.children.length) walk(el);
          else if (content) out.push({ type: 'paragraph', text: content.slice(0, 16000) });
        }
      }
    };
    walk(doc.body);
    if (out.length) return out.slice(0, 200);
  }
  return text
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 200)
    .map((p) => ({ type: 'paragraph', text: p.slice(0, 16000) }) as Block);
}
