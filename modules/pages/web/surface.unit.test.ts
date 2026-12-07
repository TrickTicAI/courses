import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { expect, it } from 'vitest';
import type { PageDocument } from '../model';
import { PageSurface } from './surface';

const page: PageDocument = {
  title: 'Studio workshop', searchTitle: '', description: '',
  sections: [
    { id: 'intro', kind: 'hero', heading: 'In the studio', text: 'A course in clay.', label: '', url: '' },
    { id: 'text', kind: 'text', heading: 'Materials', text: 'Clay and water.', label: '', url: '' },
    { id: 'closing', kind: 'cta', heading: 'Join us', text: '', label: 'Register', url: '/en/register' },
  ],
};
function render(document: PageDocument, preview = false) {
  return renderToStaticMarkup(createElement(NextIntlClientProvider, {
    locale: 'he', messages: {}, timeZone: 'UTC',
    children: createElement(PageSurface, { page: document, locale: 'he', browseLabel: 'לקטלוג הקורסים', courseCount: 0, preview }),
  }));
}

it('uses the document title for the public heading with or without an opening hero', () => {
  for (const sections of [page.sections, page.sections.slice(1), []]) {
    const html = render({ ...page, sections });
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toMatch(/<h1[^>]*>Studio workshop<\/h1>/);
  }
});

it('keeps the preview below the editor heading and preserves the section action', () => {
  const html = render(page, true);
  expect(html).not.toContain('<h1');
  expect(html).toMatch(/<h2[^>]*>Studio workshop<\/h2>/);
  expect(html).toContain('href="/en/register"');
  expect(html.indexOf('Materials')).toBeLessThan(html.indexOf('Join us'));
});

it('gives an empty published page a route to the catalogue in its language', () => {
  const html = render({ ...page, description: 'About the studio', sections: [] });
  expect(html).toContain('About the studio');
  expect(html).toMatch(/href="\/he\/courses"[^>]*>לקטלוג הקורסים/);
  expect(render(page)).not.toContain('href="/he/courses"');
});

it('shows the opening illustration once and keeps titled images in their own sections', () => {
  const hero = page.sections[0]!;
  const image = { id: 'bowl', kind: 'image' as const, heading: '', text: 'Fresh from the wheel', label: 'Clay bowl', url: '/studio/bowl.webp' };
  const rendered = render({ ...page, sections: [hero, image, ...page.sections.slice(1)] });
  expect(rendered).toMatch(/<header[^>]*>[\s\S]*<img[^>]*alt="Clay bowl"[^>]*>[\s\S]*Fresh from the wheel[\s\S]*<\/header>/);
  expect(rendered.match(/alt="Clay bowl"/g)).toHaveLength(1);

  const separate = render({ ...page, sections: [hero, { ...image, heading: 'Gallery' }] });
  expect(separate.indexOf('</header>')).toBeLessThan(separate.indexOf('Gallery'));
});
