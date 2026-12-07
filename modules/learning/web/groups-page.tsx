import { getTranslations } from 'next-intl/server';
import { and, eq, inArray } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { BookOpen, Trash2, UsersRound } from 'lucide-react';
import {
  Avatar,
  AvatarStack,
  Cover,
  EmptyState,
  PageBar,
  FactList,
  PageBody,
  Panel,
  UiLink,
  art,
  cn,
} from '@platform/ui';
import { AdminFrame } from '../../../platform/frame/admin';
import { requireViewer } from '../../../platform/frame';
import { localeOf } from '../../../platform/i18n';
import { db } from '../../../platform/db';
import { user } from '../../../platform/db/schema';
import { teachingCourses } from '../server/access';
import { courseFacts, emails, groupsOverview } from '../server/owner';
import { AddMember, GrantCourse, NewGroup } from './owner-forms';
import { RowMenu } from './owner-kit';
type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ group?: string }> };
export async function generateMetadata({ params }: Props) {
  const t = await getTranslations({
    locale: localeOf((await params).locale),
    namespace: 'learning',
  });
  return { title: t('groups') };
}
export default async function GroupsPage({ params, searchParams }: Props) {
  const locale = localeOf((await params).locale),
    path = '/admin/groups',
    v = await requireViewer(locale, path);
  if (v.role !== 'owner' && v.role !== 'admin') notFound();
  const t = await getTranslations({ locale, namespace: 'learning' });
  const groups = await groupsOverview(),
    q = await searchParams,
    g = groups.find((row) => row.id === q.group) ?? groups[0];
  const courses = await teachingCourses(v.id);
  const [people, mail, facts] = await Promise.all([
    db()
      .select({ id: user.id, name: user.name })
      .from(user)
      .where(and(inArray(user.role, ['learner', 'instructor']), eq(user.banned, false)))
      .orderBy(user.name),
    emails(g?.members.map((m) => m.id) ?? []),
    courseFacts(g?.grants.map((c) => c.id) ?? []),
  ]);
  const number = new Intl.NumberFormat(locale);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
  const inGroups = new Set(groups.flatMap((row) => row.members.map((m) => m.id))).size;
  const granted = new Set(groups.flatMap((row) => row.grants.map((c) => c.id))).size;
  return (
    <AdminFrame locale={locale} path={path}>
      <PageBar
        title={t('groups')}
        info={t('groupsInfo')}
        count={groups.length ? t('groupCount', { count: groups.length }) : undefined}
        actions={groups.length ? <NewGroup /> : null}
      />
      <PageBody>
        {g ? (
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:items-stretch">
            {/* The groups, and what all of them add up to, beside the open group. */}
            <Panel
              flush
              title={t('allGroups')}
              count={number.format(groups.length)}
              // As tall as the open group beside it: the list on top, the totals at its foot.
              className="lg:[&>[data-slot=panel-body]]:flex lg:[&>[data-slot=panel-body]]:flex-1 lg:[&>[data-slot=panel-body]]:flex-col"
            >
              <nav aria-label={t('allGroups')} className="flex-1">
                <ul className="flex flex-col py-2">
                  {groups.map((row) => {
                    const current = row.id === g.id;
                    return (
                      <li key={row.id}>
                        <UiLink
                          href={'/' + locale + path + '?group=' + row.id}
                          aria-current={current ? 'page' : undefined}
                          className={cn(
                            'relative flex items-center gap-3 px-5 py-2.5 outline-none transition-colors duration-(--motion-fast) hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                            current &&
                              'bg-surface-2 before:absolute before:inset-y-1.5 before:start-0 before:w-0.5 before:rounded-full before:bg-brand',
                          )}
                        >
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span dir="auto" className="truncate font-medium text-fg">
                              {row.name}
                            </span>
                            <span className="truncate text-sm text-fg-3">
                              {t('groupLine', {
                                members: row.members.length,
                                courses: row.grants.length,
                              })}
                            </span>
                          </span>
                          <AvatarStack names={row.members.map((m) => m.name)} />
                        </UiLink>
                      </li>
                    );
                  })}
                </ul>
              </nav>
              <FactList
                className="grid-cols-[minmax(0,max-content)_auto] gap-x-3 border-t border-line px-5 py-4 text-sm [&_dd]:num [&_dd]:font-medium"
                items={[
                  { label: t('learnersInGroups'), value: number.format(inGroups) },
                  { label: t('coursesGranted'), value: number.format(granted) },
                ]}
              />
            </Panel>

            {/* The open group as one record: its courses by their covers, then its learners. */}
            <Panel key={g.id} className="gap-6">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                <img
                  src={art.people}
                  alt=""
                  aria-hidden
                  className="size-12 shrink-0 object-contain"
                />
                <span className="flex min-w-0 flex-1 basis-48 flex-col">
                  <h2 className="truncate text-xl font-semibold text-fg">
                    <bdi>{g.name}</bdi>
                  </h2>
                  <span className="text-sm text-fg-3">
                    {t('groupLine', { members: g.members.length, courses: g.grants.length })}
                  </span>
                </span>
              </div>

              <section
                aria-labelledby="group-courses"
                className="flex flex-col gap-3 border-t border-line pt-5"
              >
                <div className="flex min-h-9 items-center gap-2">
                  <BookOpen aria-hidden className="size-5 text-fg-2" />
                  <h3 id="group-courses" className="text-md font-semibold text-fg">
                    {t('courses')}
                  </h3>
                  <span className="num rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium text-fg-2">
                    {number.format(g.grants.length)}
                  </span>
                  <span className="ms-auto">
                    <GrantCourse
                      groupId={g.id}
                      courses={courses
                        .filter((c) => !g.grants.some((x) => x.id === c.id))
                        .map((c) => ({ value: c.id, label: c.title }))}
                    />
                  </span>
                </div>
                {g.grants.length ? (
                  <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {g.grants.map((c) => {
                      const fact = facts.get(c.id);
                      return (
                        <li
                          key={c.id}
                          className="flex min-w-0 flex-col overflow-clip rounded-md ring-1 ring-line"
                        >
                          <Cover
                            src={fact?.coverId ? `/api/courses/media/${fact.coverId}` : undefined}
                            title={c.title}
                            className="aspect-video max-h-none w-full rounded-none"
                          />
                          <span className="flex items-start gap-2 p-3">
                            <span className="flex min-w-0 flex-1 flex-col">
                              <span dir="auto" className="truncate font-medium text-fg">
                                {c.title}
                              </span>
                              <span className="truncate text-sm text-fg-3">
                                {c.startsAt
                                  ? t('until', { date: date.format(c.startsAt) })
                                  : t('startsNow')}
                              </span>
                            </span>
                            <RowMenu
                              label={`${t('courseActions')}: ${c.title}`}
                              actions={[
                                {
                                  label: t('removeAccess'),
                                  danger: true,
                                  icon: <Trash2 aria-hidden />,
                                  path: 'admin/groups/grant',
                                  data: {
                                    groupId: g.id,
                                    courseId: c.id,
                                    add: false,
                                    startsAt: null,
                                  },
                                },
                              ]}
                            />
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <EmptyState
                    size="sm"
                    art={art.book}
                    title={t('noGrants')}
                    description={t('noGrantsText')}
                  />
                )}
              </section>

              <section
                aria-labelledby="group-learners"
                className="flex flex-col gap-3 border-t border-line pt-5"
              >
                <div className="flex min-h-9 items-center gap-2">
                  <UsersRound aria-hidden className="size-5 text-fg-2" />
                  <h3 id="group-learners" className="text-md font-semibold text-fg">
                    {t('learners')}
                  </h3>
                  <span className="num rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium text-fg-2">
                    {number.format(g.members.length)}
                  </span>
                  <span className="ms-auto">
                    <AddMember
                      groupId={g.id}
                      people={people
                        .filter((p) => !g.members.some((m) => m.id === p.id))
                        .map((p) => ({ value: p.id, label: p.name }))}
                    />
                  </span>
                </div>
                {g.members.length ? (
                  <ul className="grid gap-3 sm:grid-cols-2">
                    {g.members.map((m) => (
                      <li
                        key={m.id}
                        className="flex items-center gap-3 rounded-md px-3 py-2.5 ring-1 ring-line"
                      >
                        <Avatar name={m.name} decorative />
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span dir="auto" className="truncate font-medium text-fg">
                            {m.name}
                          </span>
                          <bdi dir="ltr" className="text-start text-sm wrap-anywhere text-fg-3 rtl:text-end">
                            {mail.get(m.id)}
                          </bdi>
                        </span>
                        <RowMenu
                          label={`${t('memberActions')}: ${m.name}`}
                          actions={[
                            {
                              label: t('removeFromGroup'),
                              danger: true,
                              icon: <Trash2 aria-hidden />,
                              path: 'admin/groups/member',
                              data: { groupId: g.id, userId: m.id, add: false },
                            },
                          ]}
                        />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState
                    size="sm"
                    art={art.people}
                    title={t('noMembers')}
                    description={t('noMembersText')}
                  />
                )}
              </section>
            </Panel>
          </div>
        ) : (
          <Panel>
            <EmptyState
              art={art.people}
              title={t('noGroups')}
              description={t('noGroupsText')}
              action={<NewGroup large />}
            />
          </Panel>
        )}
      </PageBody>
    </AdminFrame>
  );
}
