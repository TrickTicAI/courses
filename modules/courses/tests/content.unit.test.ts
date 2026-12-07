import { describe, it, expect } from 'vitest';
import { block, resolveVideo, localized } from '../server/content';
import { score } from '../server/quiz-schema';
import { renderNotificationEmail } from '../emails/notification';
import { visualText } from '../server/pdf';

describe('structured content', () => {
  it('normalizes video links and provider embed URLs without passing along markup or player options', () => {
    expect(resolveVideo('https://youtu.be/12345678901?t=9')).toEqual({
      provider: 'youtube',
      src: 'https://www.youtube-nocookie.com/embed/12345678901',
    });
    expect(resolveVideo('https://player.vimeo.com/video/123?h=ab123456')).toEqual({
      provider: 'vimeo',
      src: 'https://player.vimeo.com/video/123?h=ab123456',
    });
    for (const url of [
      'https://example.test/embed/123',
      'http://vimeo.com/123',
      'https://vimeo.com:81/123',
      'https://name@vimeo.com/123', // publish-scan: allow (a sign-in in a link, refused)
    ])
      expect(resolveVideo(url)).toBeNull();
    expect(
      block.safeParse({ type: 'link', text: 'Example', url: 'an incomplete URL' }).success,
    ).toBe(false);
    expect(
      block.safeParse({ type: 'paragraph', text: 'text' + String.fromCharCode(0) }).success,
    ).toBe(false);
    expect(block.safeParse({ type: 'html', html: '<p>example</p>' }).success).toBe(false);
    expect(block.safeParse({ type: 'link', text: 'file', url: 'file:///example' }).success).toBe(
      false,
    );
    expect(block.safeParse({ type: 'paragraph', text: 'Text', html: '<b>extra</b>' }).success).toBe(
      false,
    );
  });
  it('falls back to default content and preserves Hebrew direction and mixed identifiers', () => {
    expect(localized({ he: 'קורס' }, 'en', 'he')).toBe('קורס');
    expect(visualText('שלום (עולם)', 'rtl').join('')).toBe('(םלוע) םולש');
    expect(visualText('קורס ABC-12', 'rtl').join('')).toBe('ABC-12 סרוק');
    for (const lang of ['en', 'he'] as const) {
      const msg = renderNotificationEmail(
        'learner@example.test',
        'announcement',
        { [lang]: '<News & updates>' },
        lang,
      );
      expect(msg.html).toContain('dir="' + (lang === 'he' ? 'rtl' : 'ltr') + '"');
      expect(msg.html).toContain('&lt;News &amp; updates&gt;');
      expect(msg.text).toContain('<News & updates>');
    }
  });
  it('grades all four question types without accepting duplicates or rounding a score up', () => {
    const a = crypto.randomUUID(),
      b = crypto.randomUUID(),
      c = crypto.randomUUID(),
      d = crypto.randomUUID(),
      v = crypto.randomUUID(),
      w = crypto.randomUUID();
    const prompt = { en: 'Question' },
      options = [
        { id: v, label: { en: 'one' } },
        { id: w, label: { en: 'two' } },
      ];
    const qs = [
      { id: a, type: 'choice' as const, prompt, options, correct: v },
      { id: b, type: 'multiple' as const, prompt, options, correct: [v, w] },
      { id: c, type: 'boolean' as const, prompt, correct: false },
      { id: d, type: 'short' as const, prompt, accepted: ['Tel Aviv'] },
    ];
    expect(score(qs, { [a]: v, [b]: [w, v], [c]: false, [d]: '  TEL   AVIV ' })).toEqual({
      correct: 4,
      total: 4,
      score: 100,
    });
    expect(score(qs, { [b]: [v, v], [c]: 'false' }).score).toBe(0);
  });
});
