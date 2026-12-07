import { headers } from 'next/headers';
import { getTranslations } from 'next-intl/server';
import { Download, History, Inbox, Search, UserX } from 'lucide-react';
import { Avatar, Badge, EmptyState, LinkButton, PageBar, PageBody, Panel, art } from '@platform/ui';
import { AdminFrame } from '../../../platform/frame/admin';
import { viewer, one, pageMetadata, type PageProps } from '../../../platform/frame';
import { localeOf } from '../../../platform/i18n';
import { searchAccounts } from '../../accounts';
import { erasureQueue, newestPeople } from '../server/desk';
import { DeleteControl, PersonActions, PersonSearch } from './actions';
export const generateMetadata = pageMetadata('privacy');
export default async function PrivacyAdmin({ params, searchParams }: PageProps) {
  const locale = localeOf((await params).locale),
    path = '/admin/personal-data',
    actor = await viewer();
  if (!actor || actor.role === 'learner')
    return (
      <AdminFrame locale={locale} path={path}>
        {null}
      </AdminFrame>
    );
  const t = await getTranslations({ locale, namespace: 'privacy' }),
    tr = await getTranslations({ locale, namespace: 'accounts.roles' }),
    h = await headers(),
    query = one((await searchParams).q)?.slice(0, 120) ?? '';
  const [queue, people] = await Promise.all([
    erasureQueue(h),
    query ? searchAccounts(h, query, 50, 0).then((r) => r.items) : newestPeople(h),
  ]);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
  const days = (iso: string) =>
    Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000));
  const download = (id: string, name: string) => (
    <LinkButton
      variant="secondary"
      size="sm"
      download
      aria-label={t('downloadFor', { name })}
      href={'/api/admin/privacy/users/' + encodeURIComponent(id) + '/export'}
    >
      <Download aria-hidden />
      {t('downloadShort')}
    </LinkButton>
  );
  const found = people.filter((p) => actor.role === 'owner' || p.role === 'learner');
  return (
    <AdminFrame locale={locale} path={path}>
      <PageBar title={t('admin')} info={t('adminInfo')} />
      <PageBody>
        {/* The page's one action first: find whoever asked (by email or phone), then answer for them. */}
        <Panel
          flush
          icon={<Search />}
          title={t('find')}
          info={t('findInfo')}
          toolbar={<PersonSearch initial={query} />}
        >
          {found.length ? (
            <>
              {/* Before a search, the newest people: whoever just asked is usually among them. */}
              {query ? null : (
                <h3 className="px-5 pt-3 pb-1 text-xs font-medium text-fg-3">{t('newest')}</h3>
              )}
              <ul className="grid grid-cols-1 lg:grid-cols-2">
                {found.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 border-b border-line px-5 py-3 lg:odd:border-e">
                    <Avatar name={p.name} size="md" decorative />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-medium wrap-break-word text-fg">{p.name}</span>
                      <Email value={p.email} />
                    </span>
                    <PersonActions id={p.id} name={p.name} />
                  </li>
                ))}
              </ul>
            </>
          ) : query ? (
            <EmptyState size="sm" art={art.search} title={t('noMatch')} />
          ) : null}
        </Panel>
        {/* One card for deletion requests: what waits, then what was done lately (a quiet foot line when nothing was). */}
        <Panel
          flush
          icon={<UserX />}
          title={t('pending')}
          count={queue.waiting.length}
          info={t('pendingInfo')}
          footer={
            queue.recent.length ? undefined : (
              <span className="flex w-full items-center gap-2 text-sm text-fg-3">
                <History aria-hidden className="size-4 shrink-0" />
                {t('recentEmpty')}
              </span>
            )
          }
        >
          {queue.waiting.length ? (
            <ul className="flex flex-col divide-y divide-line">
              {queue.waiting.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
                  <Avatar name={p.name} size="md" decorative />
                  <span className="flex min-w-0 flex-1 basis-48 flex-col">
                    <span className="flex items-center gap-2">
                      <span className="min-w-0 font-medium wrap-break-word text-fg">{p.name}</span>
                      <Badge tone={p.role === 'learner' ? 'neutral' : 'info'}>{tr(p.role)}</Badge>
                    </span>
                    <Email value={p.email} />
                  </span>
                  <span className="flex items-center gap-2 max-sm:w-full max-sm:ps-13 sm:flex-col sm:gap-0 sm:text-center">
                    <Badge tone={days(p.requestedAt) >= 14 ? 'danger' : 'warning'} dot>
                      {t('waitingDays', { count: days(p.requestedAt) })}
                    </Badge>
                    <span className="num text-xs text-fg-3 sm:mt-1">
                      {date.format(new Date(p.requestedAt))}
                    </span>
                  </span>
                  <span className="flex items-center gap-2 max-sm:w-full max-sm:ps-13">
                    {download(p.id, p.name)}
                    <DeleteControl id={p.id} name={p.name} />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              size="sm"
              icon={<Inbox />}
              title={t('emptyTitle')}
              description={t('empty')}
            />
          )}
          {queue.recent.length ? (
            <section aria-labelledby="privacy-recent" className="border-t border-line">
              <div className="flex items-center gap-2 px-5 pt-4 pb-2">
                <History aria-hidden className="size-4 text-fg-2" />
                <h3 id="privacy-recent" className="text-sm font-semibold text-fg">
                  {t('recent')}
                </h3>
                <span className="num rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium text-fg-2">
                  {queue.recent.length}
                </span>
              </div>
              <ol className="grid grid-cols-1 pb-2 lg:grid-cols-2">
                {queue.recent.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 px-5 py-2.5">
                    <span
                      aria-hidden
                      className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-2 text-fg-2 [&_svg]:size-4"
                    >
                      {r.action === 'privacy.delete' ? <UserX /> : <Download />}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-base wrap-break-word text-fg">
                        {t(r.action === 'privacy.delete' ? 'didDelete' : 'didExport')}
                        {r.about ? <span className="text-fg-2"> · {r.about}</span> : null}
                      </span>
                      <span className="text-sm text-fg-3">
                        {r.who ?? t('someone')} ·{' '}
                        <span className="num whitespace-nowrap">{date.format(new Date(r.at))}</span>
                      </span>
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </Panel>
      </PageBody>
    </AdminFrame>
  );
}

/** A whole email address under a name: it may wrap after its @, never be cut. */
function Email({ value }: { value: string }) {
  const parts = value.split(/(?<=@)/);
  return (
    <span dir="ltr" className="text-sm wrap-break-word text-fg-3 rtl:text-end">
      {parts.map((part, i) => (
        <span key={i}>
          {part}
          {i < parts.length - 1 ? <wbr /> : null}
        </span>
      ))}
    </span>
  );
}
