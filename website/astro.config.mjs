// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

// GitHub Pages project sites live under a path, e.g. https://trickticai.github.io/tricktic-courses/.
// SITE_URL is the origin, SITE_BASE the path ('/' for a custom domain).
const site = process.env.SITE_URL || 'https://trickticai.github.io';
const base = process.env.SITE_BASE || '/tricktic-courses/';
const repo = process.env.SITE_REPO || 'TrickTicAI/courses';


const group = (label, he, directory, collapsed = false) => ({
  label,
  translations: { he },
  collapsed,
  items: [{ autogenerate: { directory } }],
});

// Starlight lets wide tables scroll sideways; make them focusable so keyboard users can
// scroll them too (WCAG 2.1.1, axe scrollable-region-focusable). Code blocks likewise. Done on the built HTML,
// because Astro 7's default Markdown processor takes no rehype plugins.
const focusableTables = {
  name: 'focusable-tables',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      const { readdir, readFile, writeFile } = await import('node:fs/promises');
      const { fileURLToPath } = await import('node:url');
      const root = fileURLToPath(dir);
      for (const entry of await readdir(root, { recursive: true })) {
        if (!entry.endsWith('.html')) continue;
        const file = `${root}/${entry}`;
        const html = await readFile(file, 'utf8');
        const out = html.replace(/<(table|pre)(?![^>]*tabindex)(?=[\s>])/g, '<$1 tabindex="0"');
        if (out !== html) await writeFile(file, out);
      }
    },
  },
};

export default defineConfig({
  site,
  base,
  trailingSlash: 'always',
  telemetry: false,
  integrations: [
    starlight({
      title: { en: 'TrickTic Courses', he: 'TrickTic Courses' },
      description: 'A free, open-source course platform you run yourself, in English and Hebrew.',
      logo: { src: './src/assets/logo.svg', alt: '' },
      favicon: '/favicon.svg',
      defaultLocale: 'root',
      locales: {
        root: { label: 'English', lang: 'en' },
        he: { label: 'עברית', lang: 'he', dir: 'rtl' },
      },
      social: [{ icon: 'github', label: 'Source code on GitHub', href: `https://github.com/${repo}` }],
      customCss: ['./src/styles/site.css'],
      components: {
        Header: './src/components/Header.astro',
        Footer: './src/components/Footer.astro',
      },
      lastUpdated: false,
      pagination: true,
      credits: false,
      sidebar: [
        {
          label: 'Overview',
          translations: { he: 'סקירה' },
          items: [
            { label: 'Home', translations: { he: 'דף הבית' }, link: '/' },
            { label: 'Compare', translations: { he: 'השוואה' }, link: '/compare/' },
            { label: 'Changelog', translations: { he: 'יומן שינויים' }, link: '/changelog/' },
            { label: 'All documentation', translations: { he: 'כל התיעוד' }, link: '/docs/' },
          ],
        },
        group('Install', 'התקנה', 'docs/install'),
        group('Run your school', 'ניהול בית הספר', 'docs/guide'),
        group('Operate', 'תפעול', 'docs/operations'),
        group('For AI agents', 'לסוכני AI', 'docs/agents', true),
        group('API', 'API', 'docs/api', true),
        group('Architecture', 'ארכיטקטורה', 'docs/architecture', true),
        group('Design', 'עיצוב', 'docs/design', true),
        group('Quality', 'איכות', 'docs/performance', true),
        group('Security', 'אבטחה', 'docs/security', true),
        group('Translating', 'תרגום', 'docs/translating', true),
        group('Decision records', 'רשומות החלטה', 'docs/decisions', true),
      ],
    }),
    focusableTables,
  ],
});
