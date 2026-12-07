import { arabicFont } from '@platform/ui/fonts';
import { Suspense } from 'react';
import { headers } from 'next/headers';
import { getTranslations } from 'next-intl/server';
import { FileText, House, Plus, Settings2 } from 'lucide-react';
import { AreaTabs, LinkButton, PageBar, PageBody } from '@platform/ui';
import { AdminFrame } from '../../../platform/frame/admin';
import { one, pageMetadata, viewer, type PageProps } from '../../../platform/frame';
import { localeOf } from '../../../platform/i18n';
import { getSetting } from '../../../platform/settings';
import { CourseGrid, listPublicCourses } from '../../courses';
import { defaultHomeDraft } from '../server/default-home';
import { editorPages } from '../server/service';
import { PageEditor, type PageState } from './editor';
import { SiteSettings } from './site-settings';

export const generateMetadata = pageMetadata('pages');
const path = '/admin/pages';
export default async function Pages({ params, searchParams }: PageProps) {
  const locale = localeOf((await params).locale);
  if ((await viewer())?.role !== 'owner')
    return (
      <AdminFrame locale={locale} path={path} ownerOnly>
        {null}
      </AdminFrame>
    );
  const t = await getTranslations({ locale, namespace: 'pages' });
  return (
    <AdminFrame locale={locale} path={path} ownerOnly>
      {/* The editor's late Arabic text swap would otherwise become the phone's largest paint (Latin is preloaded by the layout). */}
      {locale === 'ar' && <link rel="preload" as="font" href={arabicFont} type="font/woff2" crossOrigin="anonymous" />}
      <PageBar
        title={t('title')}
        info={t('description')}
        actions={
          <LinkButton variant="secondary" href={'/' + locale + path + '?new=1'}>
            <Plus aria-hidden />
            {t('new')}
          </LinkButton>
        }
      />
      <Suspense fallback={null}>
        <EditorBody locale={locale} searchParams={searchParams} />
      </Suspense>
    </AdminFrame>
  );
}

async function EditorBody({ locale, searchParams }: { locale: ReturnType<typeof localeOf>; searchParams: PageProps['searchParams'] }) {
  const query = await searchParams;
  const site = Boolean(query.site);
  const selected = one(query.page) ?? 'home';
  const [t, courseHome, rows, links, hidden, courses, school, brandColor] = await Promise.all([
    getTranslations({ locale, namespace: 'pages' }),
    getTranslations({ locale, namespace: 'courses.home' }),
    editorPages(await headers(), locale),
    getSetting('pages.links'),
    getSetting('search-visibility.hidden'),
    listPublicCourses(locale),
    getSetting('site.name'),
    getSetting('site.brandColor'),
  ]);
  const current = rows.find((row) => row.slug === selected);
  const draft = !query.new && selected === 'home' && !current ? await defaultHomeDraft(locale) : current?.draft;
  const state: PageState = query.new || !current ? 'new' : !current.published ? 'draft' : JSON.stringify(current.published) === JSON.stringify(current.draft) ? 'published' : 'changed';
  const base = '/' + locale + path;
  const others = rows.filter((r) => r.slug !== 'home');
  return (
    <PageBody>
      <AreaTabs
        label={t('title')}
        items={[
          { label: t('home'), href: base + '?page=home', icon: <House aria-hidden />, current: !site && !query.new && selected === 'home' },
          ...others.map((r) => ({ label: r.draft.title, href: base + '?page=' + r.slug, icon: <FileText aria-hidden />, current: !site && !query.new && selected === r.slug })),
          ...(query.new ? [{ label: t('new'), href: base + '?new=1', icon: <Plus aria-hidden />, current: true }] : []),
          { label: t('settings'), href: base + '?site=1', icon: <Settings2 aria-hidden />, current: site },
        ]}
      />
      {site ? (
        <SiteSettings locale={locale} initial={links[locale]} hidden={hidden} school={school} />
      ) : (
        <PageEditor
          key={locale + (query.new ? 'new-page' : selected + current?.revision)}
          locale={locale}
          slug={query.new ? '' : selected}
          initial={query.new ? undefined : draft}
          initialTitle={!query.new && selected === 'home' ? t('home') : ''}
          revision={query.new ? 0 : (current?.revision ?? 0)}
          state={state}
          courseCount={courses.length}
          brandColor={brandColor}
          coursesSlot={<CourseGrid items={courses} locale={locale} open={courseHome('viewCourse')} lead={false} />}
        />
      )}
    </PageBody>
  );
}
