import type { Block } from '../../courses';
import { ApiProblem } from '../../../platform/http/router';

// Pass only the editable text to the provider. Keep links, code, media IDs, ordering
// and block types from the reviewed revision even if a model returns extra fields.
function mapText(block: Block, translate: (text: string) => string): Block {
  switch (block.type) {
    case 'list':
      return { ...block, items: block.items.map(translate) };
    case 'image':
      return { ...block, alt: translate(block.alt) };
    case 'attachment':
      return { ...block, label: translate(block.label) };
    case 'video':
    case 'code':
      return block;
    default:
      return { ...block, text: translate(block.text) };
  }
}
export function lessonStrings(blocks: Block[]) {
  const strings: string[] = [];
  for (const block of blocks)
    mapText(block, (text) => {
      strings.push(text);
      return text;
    });
  return strings;
}
export function translatedBlocks(blocks: Block[], entries: { body: string }[]) {
  if (entries.length !== lessonStrings(blocks).length) throw new ApiProblem(400, 'invalid_draft');
  let index = 0;
  return blocks.map((block) => mapText(block, () => entries[index++].body));
}
