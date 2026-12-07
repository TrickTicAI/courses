import { headers } from 'next/headers';
import { getTranslations } from 'next-intl/server';
import { PageBar, PageBody } from '@platform/ui';
import { AdminFrame } from '../../../platform/frame/admin';
import { one, pageMetadata, viewer, type PageProps } from '../../../platform/frame';
import { localeOf } from '../../../platform/i18n';
import { getSetting } from '../../../platform/settings';
import { broadcastDesk } from '../server/service';
import { Compose, History, RecipientGroups } from './compose';
export const generateMetadata = pageMetadata('broadcasts');
export default async function Broadcasts({ params, searchParams }: PageProps) {
  const locale = localeOf((await params).locale),
    path = '/admin/broadcasts',
    person = await viewer();
  if (!person || !['admin', 'owner'].includes(person.role))
    return (
      <AdminFrame locale={locale} path={path}>
        {null}
      </AdminFrame>
    );
  const t = await getTranslations({ locale, namespace: 'broadcasts' });
  const view = one((await searchParams).view);
  const [desk, languages, school, smtp, color] = await Promise.all([
    broadcastDesk(await headers()),
    getSetting('settings.languages'),
    getSetting('site.name'),
    getSetting('email.smtp'),
    getSetting('site.brandColor'),
  ]);
  const audiences = [
    { value: 'all', label: t('everyone') },
    ...desk.courses.map((c) => ({ value: 'course:' + c.id, label: c.title })),
    ...desk.groups.map((g) => ({ value: 'group:' + g.id, label: g.name })),
  ];
  return (
    <AdminFrame locale={locale} path={path}>
      <PageBar title={t('title')} info={t('description')} count={t('meta', { count: desk.history.length })} />
      <PageBody>
        <Compose
          locale={locale}
          languages={languages}
          audiences={audiences}
          school={school}
          color={color}
          from={smtp?.from ?? null}
          aside={<RecipientGroups groups={desk.mailGroups} unsubscribed={desk.unsubscribed} />}
        />
        <History
          locale={locale}
          items={desk.history}
          audiences={audiences}
          view={view === 'scheduled' || view === 'sent' ? view : 'all'}
        />
      </PageBody>
    </AdminFrame>
  );
}
