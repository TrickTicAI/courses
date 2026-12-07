import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LessonOutline } from '../../src/frame/player';

// A finished course must never show "2/3" in a chapter next to 100% complete: the lesson that
// is open counts, and shows its tick, once it is done.
describe('LessonOutline', () => {
  const outline = (currentCompleted: boolean) =>
    renderToStaticMarkup(
      createElement(LessonOutline, {
        sections: [
          {
            title: 'Getting started',
            items: [
              { title: 'Welcome', href: '/en/learn/1', state: 'current', completed: currentCompleted },
              { title: 'Centring the clay', href: '/en/learn/2', state: 'done' },
              { title: 'First firing', href: '/en/learn/3', state: 'done' },
            ],
          },
        ],
      }),
    );

  it('counts the open lesson once it is done and ticks it', () => {
    const html = outline(true);
    expect(html).toContain('3/3');
    // Three ticks (lucide's circle-check), one per finished lesson, the open one included.
    expect(html.match(/lucide-circle-check/g)).toHaveLength(3);
    expect(html).toContain('aria-current="page"');
  });

  it('leaves the open lesson uncounted while it is not done', () => {
    const html = outline(false);
    expect(html).toContain('2/3');
    expect(html.match(/lucide-circle-check/g)).toHaveLength(2);
  });
});
