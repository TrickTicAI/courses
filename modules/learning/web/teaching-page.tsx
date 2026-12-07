import type { ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import {
  CalendarDays,
  ClipboardCheck,
  EyeOff,
  Gauge,
  MessagesSquare,
  PartyPopper,
  Star,
  UserPlus,
  Users,
  Video,
} from 'lucide-react';
import {
  Badge,
  Cover,
  EmptyState,
  LinkButton,
  PageBar,
  PageBody,
  Panel,
  Progress,
  UiLink,
  art,
  cn,
} from '@platform/ui';
import { AdminFrame } from '../../../platform/frame/admin';
import { LearnerFrame } from '../../../platform/frame/learner';
import { requireViewer } from '../../../platform/frame';
import { localeOf } from '../../../platform/i18n';
import { getSetting } from '../../../platform/settings';
import { reviewList } from '../../reviews';
import { teachingCourses } from '../server/access';
import { courseFacts, courseMomentum, learnerCount, teachingLoad } from '../server/owner';
import { EventTime, teachingSessions } from '../../courses';
import { AutoSwitch, PhoneMore } from './owner-kit';
export type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props) {
  const t = await getTranslations({
    locale: localeOf((await params).locale),
    namespace: 'learning',
  });
  return { title: t('teaching') };
}
const statusTone = { draft: 'neutral', published: 'success', archived: 'warning' } as const;
const DAY = 86_400_000;
type Tone = 'warning' | 'info' | 'success' | 'neutral';
const toneChip: Record<Tone, string> = {
  warning: 'bg-warning-soft text-warning',
  info: 'bg-info-soft text-info',
  success: 'bg-success-soft text-success',
  neutral: 'bg-surface-2 text-fg-2',
};
/** One thing that waits for the teacher: what it is, where, and the one step that handles it. */
type Todo = { key: string; tone: Tone; icon: ReactNode; title: ReactNode; when?: ReactNode; line: ReactNode; action?: ReactNode };

export default async function TeachingHome({ params }: Props) {
  const locale = localeOf((await params).locale),
    path = '/admin/teaching';
  const person = await requireViewer(locale, path);
  if (person.role === 'learner') notFound();
  const t = await getTranslations({ locale, namespace: 'learning' });
  const list = await teachingCourses(person.id),
    admin = person.role !== 'instructor',
    owner = person.role === 'owner',
    Frame = admin ? AdminFrame : LearnerFrame;
  const ids = list.map((c) => c.id);
  const now = new Date(),
    weekAgo = new Date(+now - 7 * DAY);
  const [facts, load, learners, joined, momentum, sessions, ratings] = await Promise.all([
    courseFacts(ids),
    teachingLoad(ids),
    learnerCount(ids),
    learnerCount(ids, undefined, weekAgo),
    courseMomentum(ids, weekAgo),
    teachingSessions(ids, admin, now, new Date(+now + 7 * DAY), locale),
    owner ? Promise.all(ids.map((id) => reviewList(id, person.id))) : Promise.resolve([]),
  ]);
  const reviews = ratings.flat().filter((r) => !r.hidden);
  const average = reviews.length ? reviews.reduce((n, r) => n + r.rating, 0) / reviews.length : null;
  const number = new Intl.NumberFormat(locale);
  const titleOf = (id: string | null) => (id ? list.find((c) => c.id === id)?.title : undefined);
  const teaching = list.filter((c) => facts.get(c.id)?.status !== 'archived');
  // One definition everywhere on the page: lessons finished out of every lesson each learner could
  // finish. Per course on its card; here added up over every course, so big courses weigh more.
  const totals = teaching.reduce(
    (n, c) => ({ done: n.done + (momentum.get(c.id)?.done ?? 0), slots: n.slots + (momentum.get(c.id)?.slots ?? 0) }),
    { done: 0, slots: 0 },
  );
  const progress = totals.slots ? Math.round((totals.done * 100) / totals.slots) : 0;

  // What needs the teacher, most pressing first: work to review, this week's live sessions, new
  // learners to welcome, then lessons and courses still hidden from learners.
  const todos: Todo[] = [];
  for (const [courseId, n] of [...load.pending.entries()].sort((a, b) => b[1] - a[1]))
    todos.push({
      key: 'review' + courseId,
      tone: 'warning',
      icon: <ClipboardCheck />,
      title: t('today.review', { count: n }),
      line: titleOf(courseId),
      action: (
        <LinkButton size="sm" variant="secondary" href={`/${locale}${path}/${courseId}?tab=queue`}>
          {t('reviewShort')}
        </LinkButton>
      ),
    });
  for (const s of sessions.slice(0, 3))
    todos.push({
      key: 'session' + s.id + s.n,
      tone: 'info',
      icon: <Video />,
      title: <span dir="auto">{s.title}</span>,
      // The time keeps its own line, whole; the course under it may be cut.
      when: <EventTime start={s.startsAt.toISOString()} end={s.endsAt.toISOString()} locale={locale} className="whitespace-nowrap" />,
      line: titleOf(s.courseId) ?? t('today.everyone'),
      action: admin ? (
        <LinkButton size="sm" variant="ghost" href={`/${locale}/admin/events`}>
          {t('open')}
        </LinkButton>
      ) : undefined,
    });
  if (joined)
    todos.push({
      key: 'joined',
      tone: 'success',
      icon: <UserPlus />,
      title: t('today.joined', { count: joined }),
      line: teaching
        .filter((c) => momentum.get(c.id)?.joined)
        .map((c) => c.title)
        .join(' · '),
      action: admin ? (
        <LinkButton size="sm" variant="ghost" href={`/${locale}/admin/users`}>
          {t('today.people')}
        </LinkButton>
      ) : undefined,
    });
  for (const [courseId, n] of load.drafts)
    todos.push({
      key: 'drafts' + courseId,
      tone: 'neutral',
      icon: <EyeOff />,
      title: t('today.drafts', { count: n }),
      line: titleOf(courseId),
      action: admin ? (
        <LinkButton size="sm" variant="ghost" href={`/${locale}/admin/courses/${courseId}`}>
          {t('editCourse')}
        </LinkButton>
      ) : undefined,
    });
  if (admin)
    for (const c of list.filter((c) => facts.get(c.id)?.status === 'draft'))
      todos.push({
        key: 'course' + c.id,
        tone: 'neutral',
        icon: <EyeOff />,
        title: t('today.draftCourse'),
        line: c.title,
        action: (
          <LinkButton size="sm" variant="ghost" href={`/${locale}/admin/courses/${c.id}`}>
            {t('editCourse')}
          </LinkButton>
        ),
      });

  const today = (
    <Panel flush icon={<ClipboardCheck />} title={t('needsYou')} count={todos.length ? number.format(todos.length) : undefined} className="h-full">
      {todos.length ? (
        <ul className="flex flex-col divide-y divide-line">
          {todos.map((item) => (
            <li key={item.key} className="flex items-center gap-3 px-5 py-3">
              <span
                aria-hidden
                className={cn('flex size-9 shrink-0 items-center justify-center rounded-full [&_svg]:size-4.5', toneChip[item.tone])}
              >
                {item.icon}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-base font-medium text-fg">{item.title}</span>
                {item.when ? <span className="text-sm text-fg-2">{item.when}</span> : null}
                {item.line ? <span className="line-clamp-2 text-sm text-fg-3">{item.line}</span> : null}
              </span>
              {item.action ? <span className="shrink-0">{item.action}</span> : null}
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-5 py-10 text-center">
          <span aria-hidden className="flex size-12 items-center justify-center rounded-full bg-success-soft text-success [&_svg]:size-6">
            <PartyPopper />
          </span>
          <p className="text-md font-semibold text-fg">{t('today.clear')}</p>
          <p className="text-base text-fg-3">{t('today.clearText')}</p>
        </div>
      )}
    </Panel>
  );

  const glance = [
    { key: 'learners', icon: <Users />, label: t('learners'), detail: joined ? t('today.joinedShort', { count: joined }) : t('acrossCourses'), value: number.format(learners) },
    {
      key: 'progress',
      icon: <Gauge />,
      label: t('today.progress'),
      detail: t('today.progressText'),
      value: new Intl.NumberFormat(locale, { style: 'percent' }).format(progress / 100),
    },
    { key: 'sessions', icon: <CalendarDays />, label: t('today.sessions'), detail: t('today.sessionsText'), value: number.format(sessions.length) },
    ...(owner
      ? [
          {
            key: 'rating',
            icon: <Star />,
            label: t('rating'),
            detail: t('reviewCount', { count: reviews.length }),
            value:
              average === null
                ? '–'
                : new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(average),
          },
        ]
      : []),
  ];
  const controls = admin ? (
    <Panel title={t('site')} icon={<MessagesSquare aria-hidden />}>
      <div className="-my-1 grid gap-x-10 max-md:divide-y max-md:divide-line md:grid-cols-2">
        <AutoSwitch
          path="admin/discussions/site"
          enabled={await getSetting('discussions.enabled')}
          label={t('siteDiscussionShort')}
          info={t('siteDiscussion')}
        />
        {owner ? (
          <AutoSwitch
            path="admin/reviews/visibility"
            enabled={await getSetting('reviews.public')}
            label={t('reviewsPublicShort')}
            info={t('reviewsPublic')}
          />
        ) : null}
      </div>
    </Panel>
  ) : null;
  // The figures beside the to-do list, as tall as it.
  const aside = (
    <div className="flex min-w-0 flex-col">
      <Panel title={t('today.glance')} icon={<Gauge />} className="flex-1">
        <ul className="-my-1 flex flex-1 flex-col divide-y divide-line">
          {glance.map((g) => (
            <li key={g.key} className="flex flex-1 items-center gap-3 py-2.5">
              <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-md bg-surface-2 text-fg-2 [&_svg]:size-4">
                {g.icon}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-base text-fg">{g.label}</span>
                <span className="text-sm text-fg-3 max-sm:hidden">{g.detail}</span>
              </span>
              <span className="num shrink-0 text-lg font-semibold text-fg">{g.value}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );

  const coursesPanel = (
    <Panel title={t('courses')} count={number.format(list.length)}>
      {list.length ? (
        <PhoneMore className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" total={list.length} more={t('today.allCourses', { count: list.length })}>
          {list.map((c, index) => {
            const f = facts.get(c.id);
            const m = momentum.get(c.id);
            const waiting = load.pending.get(c.id) ?? 0;
            return (
              <li key={c.id}>
                <UiLink
                  href={`/${locale}${path}/${c.id}`}
                  className="group flex h-full gap-3 rounded-lg bg-surface p-3 ring-1 ring-line outline-none transition-colors duration-(--motion-fast) hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Cover
                    src={f?.coverId ? `/api/courses/media/${f.coverId}` : undefined}
                    title={c.title}
                    priority={index < 2}
                    className="aspect-square max-h-none w-20 shrink-0 rounded-md"
                  />
                  <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <span className="flex items-start gap-2">
                      <span className="line-clamp-2 min-w-0 flex-1 text-base font-semibold text-fg">{c.title}</span>
                      {waiting ? (
                        <Badge tone="warning">{t('toReview', { count: waiting })}</Badge>
                      ) : f && f.status !== 'published' ? (
                        <Badge tone={statusTone[f.status as keyof typeof statusTone] ?? 'neutral'} dot>
                          {t(`status.${f.status}`)}
                        </Badge>
                      ) : null}
                    </span>
                    <span className="text-sm text-fg-3">
                      {t('courseLine', { learners: f?.learners ?? 0, lessons: load.lessons.get(c.id) ?? 0 })}
                    </span>
                    {m?.progress ? (
                      <Progress
                        value={m?.progress ?? 0}
                        size="sm"
                        tone={m?.progress === 100 ? 'success' : 'brand'}
                        aria-label={t('today.courseProgress', { title: c.title })}
                        label={<span className="text-xs text-fg-3">{t('today.average', { percent: m?.progress ?? 0 })}</span>}
                        className="mt-auto"
                      />
                    ) : (
                      <span className="mt-auto text-xs text-fg-3">{t(f?.learners ? 'today.noneFinished' : 'today.noLearners')}</span>
                    )}
                  </span>
                </UiLink>
              </li>
            );
          })}
        </PhoneMore>
      ) : (
        <EmptyState title={t('noCourses')} description={t('noCoursesText')} art={art.book} />
      )}
    </Panel>
  );
  return (
    <Frame locale={locale} path={path}>
      <PageBar
        title={t('teaching')}
        info={t('teachingInfo')}
        count={t('courseCount', { count: list.length })}
        actions={
          admin ? (
            <LinkButton href={`/${locale}/admin/groups`} variant="secondary">
              <Users aria-hidden />
              {t('groups')}
            </LinkButton>
          ) : null
        }
      />
      <PageBody>
        {/* What needs you today leads; the figures and school-wide switches stand beside it, the same height. */}
        <div className="grid items-stretch gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
          {today}
          {aside}
        </div>
        {coursesPanel}
        {controls}
      </PageBody>
    </Frame>
  );
}
