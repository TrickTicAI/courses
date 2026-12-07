import { describe, it, expect } from 'vitest';
import { block } from '../server/content';
import { BLOCK_TYPES, blankBlock, blockProblem, normalize, pastedBlocks } from '../web/admin/blocks-model';
import { percentTracker, providerFor } from '../web/content/video';

const asset = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const id = () => '0f8fad5b-d9cb-469f-a165-70867728950e';

describe('block editor rules', () => {
  it('waits to save until a block would pass the server schema', () => {
    for (const type of BLOCK_TYPES) {
      const fresh = blankBlock(type, id);
      // Every block the editor would autosave also passes the server's validation.
      if (!blockProblem(fresh)) expect(block.safeParse(normalize([fresh])[0]).success, type).toBe(true);
    }
    expect(blockProblem({ type: 'heading', level: 2, text: '  ' })).toBe('text');
    expect(blockProblem({ type: 'link', text: 'Docs', url: 'http://example.test' })).toBe('url');
    expect(blockProblem({ type: 'video', id: id(), src: 'https://example.test/video' })).toBe('video');
    expect(blockProblem({ type: 'image', assetId: '', alt: '' })).toBe('upload');
    expect(blockProblem({ type: 'code', code: 'x', language: 'c sharp' })).toBe('language');

    const complete = normalize([
      { type: 'heading', level: 3, text: ' Intro ' },
      { type: 'link', text: 'Docs', url: 'https://example.test/docs' },
      { type: 'video', id: id(), src: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ' },
      { type: 'image', assetId: asset, alt: '' },
      { type: 'attachment', assetId: asset, label: ' Slides ' },
      { type: 'list', ordered: true, items: ['One', '', 'Two'] },
      { type: 'callout', tone: 'tip', text: 'Remember' },
      { type: 'code', code: 'let a = 1;', language: 'ts' },
    ]);
    for (const b of complete) expect(blockProblem(b)).toBeNull();
    for (const b of complete) expect(block.safeParse(b).success).toBe(true);
    expect(complete[2]).toMatchObject({ src: 'https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ' });
    expect(complete[5]).toMatchObject({ items: ['One', 'Two'] });
  });

  it('turns pasted plain text into paragraphs, never markup', () => {
    expect(pastedBlocks('', 'First paragraph\nstill first\n\n  Second <b>bold</b> \n\n\n')).toEqual([
      { type: 'paragraph', text: 'First paragraph\nstill first' },
      { type: 'paragraph', text: 'Second <b>bold</b>' },
    ]);
    expect(pastedBlocks('', '   ')).toEqual([]);
  });
});

describe('video providers', () => {
  it('chooses the provider from the stored player URL and switches on its message API', () => {
    expect(providerFor('https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ').id).toBe('youtube');
    expect(providerFor('https://player.vimeo.com/video/76979871').id).toBe('vimeo');
    expect(providerFor('not a url').id).toBe('embed');
    const yt = new URL(providerFor('https://www.youtube-nocookie.com/embed/x').playerUrl(new URL('https://www.youtube-nocookie.com/embed/x'), 'https://school.test'));
    expect(yt.searchParams.get('enablejsapi')).toBe('1');
    expect(yt.searchParams.get('origin')).toBe('https://school.test');
  });

  it('reports the furthest point reached in steps, the 90% threshold and the end', () => {
    const sent: number[] = [];
    const track = percentTracker(10, (p) => sent.push(p));
    for (const second of [0, 5, 12, 12, 30, 61, 40, 89, 91, 99.5]) track(second, 100);
    expect(sent).toEqual([30, 61, 89, 91, 100]);
  });
});

describe('identifiers in the browser', () => {
  it('mints valid UUIDs even where crypto.randomUUID is missing (plain HTTP)', async () => {
    const { newId } = await import('../web/lib/client');
    const original = crypto.randomUUID;
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
    try {
      const ids = new Set(Array.from({ length: 50 }, () => newId()));
      expect(ids.size).toBe(50);
      for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    } finally {
      Object.defineProperty(crypto, 'randomUUID', { value: original, configurable: true });
    }
  });
});
