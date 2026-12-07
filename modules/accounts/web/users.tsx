import { z } from 'zod';
import { listGroups } from '../../groups';
import { headers } from 'next/headers';
import { getTranslations } from 'next-intl/server';
import { History, Ticket, Users } from 'lucide-react';
import { AreaTabs, PageBar, PageBody, StatLink, StatRow, art } from '@platform/ui';
import { localeOf } from '../../../platform/i18n';
import { getSetting } from '../../../platform/settings';
import { AdminFrame } from '../../../platform/frame/admin';
import { one, pageMetadata, viewer, type PageProps } from '../../../platform/frame';
import { auditList, listInvites } from '../server/account';
import { peopleDesk, peopleViews } from '../server/people';
import { courseChoices, namesOf } from '../server/directory';
import { ActivityLog, InvitationsList, PeopleList } from './users-client';
import { invitationViews } from './views';
import { InviteDialog } from './invite-dialog';

export const generateMetadata = pageMetadata('accounts.users');
const PAGE = 10;
const TABS = ['people', 'invitations', 'activity'] as const;

export default async function UsersPage({ params, searchParams }: PageProps) {
  const locale = localeOf((await params).locale);
  const query = await searchParams;
  const tab = TABS.find((x) => x === one(query.tab)) ?? 'people';
  const search = one(query.q)?.trim().slice(0, 120) || undefined;
  const group = z.uuid().safeParse(one(query.group)).data;
  const view = peopleViews.find((v) => v === one(query.view)) ?? 'all';
  const inviteView = invitationViews.find((v) => v === one(query.view)) ?? 'all';
  const page = Math.max(1, Math.min(1000, Number(one(query.page)) || 1));
  const selected = one(query.person);
  const person = await viewer();
  const allowed = person && (person.role === 'owner' || person.role === 'admin');
  const h = await headers();
  const data = allowed
    ? await Promise.all([
        peopleDesk(h, {
          search,
          view,
          groupId: group,
          limit: PAGE,
          offset: (page - 1) * PAGE,
          open: selected,
        }),
        listInvites(h, 100, 0),
        tab === 'activity' ? auditList(h, 100, 0) : Promise.resolve({ items: [] }),
        courseChoices(),
        getSetting('email.smtp'),
        listGroups(),
      ])
    : null;
  const t = await getTranslations({ locale, namespace: 'accounts.users' });
  const base = `/${locale}/admin/users`;
  const figures = data?.[0].figures;
  return (
    <AdminFrame locale={locale} path="/admin/users">
      {data && person && figures ? (
        <>
          <PageBar
            title={t('title')}
            info={t('description')}
            actions={
              <InviteDialog
                locale={locale}
                courses={data[3]}
                mail={Boolean(data[4])}
                owner={person.role === 'owner'}
              />
            }
          />
          <PageBody>
            <AreaTabs
              label={t('title')}
              items={[
                {
                  label: t('tabs.people'),
                  href: base,
                  icon: <Users aria-hidden />,
                  current: tab === 'people',
                },
                {
                  label: t('tabs.invitations'),
                  href: `${base}?tab=invitations`,
                  icon: <Ticket aria-hidden />,
                  current: tab === 'invitations',
                },
                {
                  label: t('tabs.activity'),
                  href: `${base}?tab=activity`,
                  icon: <History aria-hidden />,
                  current: tab === 'activity',
                },
              ]}
            />
            {tab === 'people' ? (
              <>
                <PeopleList
                  locale={locale}
                  me={{ id: person.id, role: person.role }}
                  users={data[0].items}
                  total={data[0].total}
                  views={data[0].views}
                  view={view}
                  groups={data[5]}
                  group={group}
                  openCourses={data[0].openCourses}
                  page={page}
                  pageSize={PAGE}
                  search={search ?? ''}
                  selected={selected}
                  summary={
                    <StatRow className="grid-cols-1 xl:grid-cols-1">
                      <StatLink
                        art={art.people}
                        label={t('figures.learners')}
                        detail={t('figures.learnersDetail', { count: figures.newThisMonth })}
                        value={figures.learners}
                        href={`${base}?view=learners`}
                      />
                      <StatLink
                        label={t('figures.unconfirmed')}
                        detail={t('figures.unconfirmedDetail')}
                        value={figures.unconfirmed}
                        tone={figures.unconfirmed ? 'warning' : 'default'}
                        href={`${base}?view=unconfirmed`}
                      />
                    </StatRow>
                  }
                />
              </>
            ) : tab === 'invitations' ? (
              <InvitationsList
                locale={locale}
                me={{ id: person.id, role: person.role }}
                invitations={data[1].items}
                courses={data[3]}
                view={inviteView}
              />
            ) : (
              <ActivityLog
                locale={locale}
                audit={data[2].items}
                names={await namesOf([
                  ...new Set(
                    data[2].items.flatMap((a) =>
                      a.actorId ? [a.actorId, a.subject] : [a.subject],
                    ),
                  ),
                ])}
              />
            )}
          </PageBody>
        </>
      ) : null}
    </AdminFrame>
  );
}
