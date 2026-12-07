import { and, eq, isNotNull, sql } from 'drizzle-orm';
import { db } from '../../../platform/db';
import { ApiProblem } from '../../../platform/http/router';
import { getSetting, setSetting } from '../../../platform/settings';
import { administrative, audit } from '../../accounts';
import type { PageDocument, SiteLinks } from '../model';
import { pages } from '../db/schema';

const key = (slug: string, locale: string) => and(eq(pages.slug, slug), eq(pages.locale, locale));
export async function publishedPage(slug: string, locale: string) {
  const [row] = await db().select({ page: pages.published }).from(pages).where(key(slug, locale));
  return row?.page ?? null;
}
/** True when a published page shows the picture at this address in an image section. */
export async function pageShowsImage(url: string) {
  const shown = JSON.stringify([{ kind: 'image', url }]);
  const [row] = await db()
    .select({ slug: pages.slug })
    .from(pages)
    .where(sql`${pages.published} -> 'sections' @> ${shown}::jsonb`)
    .limit(1);
  return row !== undefined;
}
export async function pageLanguagesForPath(path: string, enabled: string[]) {
  const match = /^\/p\/([a-z0-9-]+)(?:[?#].*)?$/.exec(path);
  if (!match) return enabled;
  const variants = await db().select({ locale: pages.locale }).from(pages)
    .where(and(eq(pages.slug, match[1]), isNotNull(pages.published)));
  return enabled.filter((locale) => variants.some((page) => page.locale === locale));
}

export const publicPageList = () =>
  db()
    .select({
      slug: pages.slug,
      locale: pages.locale,
      updated: pages.publishedAt,
    })
    .from(pages)
    .where(isNotNull(pages.published));
export function editorPages(headers: Headers, locale: string) {
  return administrative(headers, true, (tx) =>
    tx.select().from(pages).where(eq(pages.locale, locale)).orderBy(pages.slug),
  );
}
export function savePage(
  headers: Headers,
  input: {
    slug: string;
    locale: string;
    document: PageDocument;
    revision: number;
    publish: boolean;
  },
) {
  return administrative(headers, true, async (tx, actor) => {
    const { slug, locale, document: draft } = input;
    const [prior] = await tx.select().from(pages).where(key(slug, locale)).for('update');
    if ((prior?.revision ?? 0) !== input.revision) throw new ApiProblem(409, 'stale_revision');
    if (
      input.publish &&
      draft.sections.some(
        (s) =>
          ((s.kind === 'image' || s.kind === 'cta') && (!s.url || !s.label.trim())) ||
          (s.kind === 'faq' && (!s.heading.trim() || !s.text.trim())),
      )
    )
      throw new ApiProblem(400, 'invalid_input');
    const revision = input.revision + 1;
    const values = {
      draft,
      revision,
      ...(input.publish ? { published: draft, publishedAt: new Date() } : {}),
    };
    if (prior) await tx.update(pages).set(values).where(key(slug, locale));
    else await tx.insert(pages).values({ slug, locale, ...values });
    await audit(tx, actor.id, input.publish ? 'pages.publish' : 'pages.save', locale + '/' + slug);
    return { revision };
  });
}
export function saveSiteLinks(headers: Headers, locale: string, links: SiteLinks, hidden: boolean) {
  return administrative(headers, true, async (tx, actor) => {
    const current = await getSetting('pages.links', tx);
    await setSetting('pages.links', { ...current, [locale]: links }, tx);
    await setSetting('search-visibility.hidden', hidden, tx);
    await audit(tx, actor.id, 'pages.settings', locale);
    return { ok: true } as const;
  });
}
