import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { and, eq, inArray } from 'drizzle-orm';
import {
  ArrowLeft,
  CalendarClock,
  ClipboardCheck,
  Eye,
  EyeOff,
  FileText,
  Layers,
  MessagesSquare,
  Pencil,
  Settings2,
  Star,
  Trash2,
  UserRound,
  Users,
} from 'lucide-react';
import {
  Avatar,
  Badge,
  EmptyState,
  LinkButton,
  PageBar,
  PageBody,
  PageColumns,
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
import { db } from '../../../platform/db';
import { user } from '../../../platform/db/schema';
import { readCurriculum, lessonText, localized, getCourseProgressRows } from '../../courses';
import { submissionsFor, task } from '../../assignments';
import { courseRules, quizChoices } from '../../release-rules';
import { courseDiscussionEnabled, discussionEnabled, thread } from '../../discussions';
import { listGroups, groupRoster } from '../../groups';
import { reviewList } from '../../reviews';
import { teachingCourses, teachingRole, assignedInstructors } from '../server/access';
import { courseLearners, emails, lessonFinishers } from '../server/owner';
import { CourseOverview } from './course-overview';
import { LessonSettings } from './release';
import { OwnerDiscussion } from './owner-discussion';
import { OwnerQueue, type QueueRow } from './owner-queue';
import { OwnerRoster } from './owner-roster';
import { AssignInstructor, CourseDetailsForm } from './owner-forms';
import { AutoSwitch, RowMenu, SendButton } from './owner-kit';
type Props = {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ item?: string; group?: string; tab?: string; view?: string }>;
};
export { generateMetadata } from './teaching-page';
const statusTone = { draft: 'neutral', published: 'success', archived: 'warning' } as const;
function Stars({ rating, label }: { rating: number; label: string }) {
  return (
    <span role="img" aria-label={label} className="inline-flex shrink-0 items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          aria-hidden
          className={cn('size-4', n <= rating ? 'fill-current text-warning' : 'text-line-strong')}
        />
      ))}
    </span>
  );
}
export default async function TeachingCourse({ params, searchParams }: Props) {
  const { locale: raw, id } = await params,
    locale = localeOf(raw),
    path = '/admin/teaching/' + id;
  const person = await requireViewer(locale, path),
    t = await getTranslations({ locale, namespace: 'learning' });
  if (!z.uuid().safeParse(id).success) notFound();
  if (!(await teachingCourses(person.id)).some((c) => c.id === id)) notFound();
  const role = await teachingRole(db(), person.id, id);
  if (!role) notFound();
  const [tree, rules, quizzes, q] = await Promise.all([
    readCurriculum(db(), id),
    courseRules(db(), id),
    quizChoices(db(), id),
    searchParams,
  ]);
  const syllabus = tree.sections.flatMap((s, index) => [
    {
      id: s.id,
      kind: 'section' as const,
      chapter: index + 1,
      title: localized(s.titles, locale, tree.defaultLocale)!,
      published: s.status === 'published',
    },
    ...s.lessons.map((l) => ({
      id: l.id,
      kind: 'lesson' as const,
      chapter: index + 1,
      title: lessonText(l.translations, locale, tree.defaultLocale).title,
      published:
        tree.status === 'published' && s.status === 'published' && l.status === 'published',
    })),
  ]);
  const lessons = syllabus.filter((i) => i.kind === 'lesson');
  const item = syllabus.find((i) => i.id === q.item) ?? lessons[0] ?? syllabus[0];
  const chapters = new Map(syllabus.filter((i) => i.kind === 'section').map((i) => [i.chapter, i.title]));
  const rule = item
    ? rules.find((r) => r.lessonId === item.id || r.sectionId === item.id)
    : undefined;
  const base = '/' + locale + path;
  const tabs = [
    'overview',
    'curriculum',
    'queue',
    'roster',
    'settings',
    ...(role === 'owner' ? ['reviews'] : []),
  ] as const;
  const tab = tabs.find((v) => v === q.tab) ?? (q.item ? 'curriculum' : 'overview');
  const admin = role !== 'instructor',
    Frame = admin ? AdminFrame : LearnerFrame;
  const title = localized(tree.translations, locale, tree.defaultLocale)?.title ?? tree.slug;
  const earlier = syllabus
    .slice(0, syllabus.indexOf(item))
    .filter((i) => i.kind === 'lesson')
    .map((i) => ({ value: i.id, label: i.title }));
  const [submitted, learners, reviews] = await Promise.all([
    submissionsFor(
      db(),
      lessons.map((l) => l.id),
    ),
    courseLearners(id),
    role === 'owner' ? reviewList(id, person.id) : Promise.resolve([]),
  ]);
  const seen = new Set<string>();
  const queueRows: QueueRow[] = submitted.map((r) => {
    const key = r.userId + r.lessonId,
      latest = !seen.has(key);
    seen.add(key);
    return {
      ...r,
      lesson: lessons.find((l) => l.id === r.lessonId)?.title ?? '',
      latest,
      at: r.createdAt.toISOString(),
    };
  });
  const number = new Intl.NumberFormat(locale);
  const shownReviews = reviews.filter((r) => !r.hidden);
  const average = shownReviews.length ? shownReviews.reduce((n, r) => n + r.rating, 0) / shownReviews.length : null;

  async function roster() {
    const groups = admin ? await listGroups() : [];
    const members = await Promise.all(
      groups.map(async (g) => ({ id: g.id, people: new Set((await groupRoster(db(), g.id)).map((p) => p.id)) })),
    );
    const progress = new Map(
      (await getCourseProgressRows(id)).map((p) => [p.userId, p.percent]),
    );
    return (
      <OwnerRoster
        locale={locale}
        group={q.group}
        groups={groups.map((g) => ({ id: g.id, name: g.name }))}
        rows={learners.map((p) => ({
          id: p.id,
          name: p.name,
          email: p.email,
          joined: p.joined.toISOString(),
          percent: progress.get(p.id) ?? 0,
          groups: members.filter((m) => m.people.has(p.id)).map((m) => m.id),
        }))}
      />
    );
  }
  async function settings() {
    const assigned = admin ? await assignedInstructors(db(), id) : [];
    const mail = await emails(assigned.map((p) => p.id));
    const people = admin
      ? await db()
          .select({ id: user.id, name: user.name })
          .from(user)
          .where(and(inArray(user.role, ['learner', 'instructor']), eq(user.banned, false)))
          .orderBy(user.name)
      : [];
    const copy = tree.translations[locale] ?? tree.translations[tree.defaultLocale];
    return (
      <PageColumns
        asideLabel={t('settings')}
        aside={
          <>
            <Panel title={t('discussion')} icon={<MessagesSquare aria-hidden />}>
              <AutoSwitch
                path="discussions/course"
                data={{ courseId: id }}
                enabled={await courseDiscussionEnabled(db(), id)}
                label={t('discussionShort')}
                info={t('discussionOn')}
              />
            </Panel>
            {admin ? (
              <Panel
                title={t('instructors')}
                icon={<UserRound aria-hidden />}
                count={assigned.length}
                action={
                  <AssignInstructor
                    courseId={id}
                    people={people
                      .filter((p) => !assigned.some((a) => a.id === p.id))
                      .map((p) => ({ value: p.id, label: p.name }))}
                  />
                }
              >
                {assigned.length ? (
                  <ul className="-my-2 flex flex-col divide-y divide-line">
                    {assigned.map((p) => (
                      <li key={p.id} className="flex items-center gap-3 py-2.5">
                        <Avatar name={p.name} decorative />
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span dir="auto" className="truncate font-medium text-fg">{p.name}</span>
                          <bdi dir="ltr" className="truncate text-start text-sm text-fg-3">
                            {mail.get(p.id)}
                          </bdi>
                        </span>
                        <RowMenu
                          label={`${t('instructorActions')}: ${p.name}`}
                          actions={[
                            {
                              label: t('remove'),
                              danger: true,
                              icon: <Trash2 aria-hidden />,
                              path: 'admin/learning/instructor',
                              data: { courseId: id, userId: p.id, assigned: false },
                            },
                          ]}
                        />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-base text-fg-3">{t('emptyInstructors')}</p>
                )}
              </Panel>
            ) : null}
          </>
        }
      >
        <CourseDetailsForm
          courseId={id}
          revision={tree.revision}
          locale={locale}
          title={copy?.title ?? ''}
          description={copy?.description ?? ''}
        />
      </PageColumns>
    );
  }
  async function editor() {
    if (!item)
      return (
        <Panel>
          <EmptyState art={art.book} title={t('noLessons')} description={t('noLessonsText')} />
        </Panel>
      );
    const active = item.kind === 'lesson' && item.published && (await discussionEnabled(db(), id));
    const ruled = new Set(rules.map((r) => r.lessonId ?? r.sectionId));
    const tasks = new Set(
      (await Promise.all(lessons.map(async (l) => ((await task(db(), l.id)) ? l.id : null)))).filter(
        Boolean,
      ),
    );
    return (
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
        {/* The outline sits on the canvas, not in a card, so it never ends short of the settings beside it; it stays in view while they scroll. */}
        <nav aria-labelledby="outline-title" className="flex min-w-0 flex-col gap-2 lg:sticky lg:top-6">
          <h2 id="outline-title" className="flex items-center gap-2 px-3 text-sm font-medium text-fg-3">
            {t('curriculum')}
            <span className="num">{number.format(lessons.length)}</span>
          </h2>
          <ul className="flex flex-col gap-0.5">
            {syllabus.map((i) => {
              const current = i.id === item.id;
              return (
                <li key={i.id} className={i.kind === 'section' && i.chapter > 1 ? 'mt-3' : undefined}>
                  <UiLink
                    href={base + '?item=' + i.id}
                    aria-current={current ? 'page' : undefined}
                    className={cn(
                      'flex min-h-10 items-center gap-2.5 rounded-md px-3 py-2 text-start outline-none transition-colors duration-(--motion-fast) hover:bg-surface/60 focus-visible:ring-2 focus-visible:ring-ring',
                      current && 'bg-surface shadow-control ring-1 ring-line hover:bg-surface',
                      i.kind === 'lesson' && 'ps-9',
                    )}
                  >
                    {i.kind === 'section' ? <Layers aria-hidden className="size-4 shrink-0 text-fg-3" /> : null}
                    <span className="flex min-w-0 flex-1 flex-col">
                      {i.kind === 'section' ? (
                        <span className="text-xs font-medium text-fg-3">{t('chapterN', { n: i.chapter })}</span>
                      ) : null}
                      <span className={cn('truncate', i.kind === 'section' ? 'text-sm font-semibold text-fg' : 'text-base text-fg', current && 'font-medium')}>
                        {i.title}
                      </span>
                    </span>
                    {!i.published ? <Badge className="shrink-0">{t('draft')}</Badge> : null}
                    {ruled.has(i.id) ? <CalendarClock aria-label={t('hasRule')} className="size-4 shrink-0 text-fg-3" /> : null}
                    {tasks.has(i.id) ? <ClipboardCheck aria-label={t('hasAssignment')} className="size-4 shrink-0 text-fg-3" /> : null}
                  </UiLink>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="flex min-w-0 flex-col gap-5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {item.kind === 'section' ? (
              <Layers aria-hidden className="size-5 text-fg-3" />
            ) : (
              <FileText aria-hidden className="size-5 text-fg-3" />
            )}
            <h2 className="min-w-0 text-lg font-semibold text-fg">{item.title}</h2>
            <span className="text-sm text-fg-3">
              {item.kind === 'section' ? t('chapterN', { n: item.chapter }) : t('lessonOf', { n: item.chapter })}
            </span>
            <Badge tone={item.published ? 'success' : 'neutral'} dot>
              {t(item.published ? 'live' : 'draft')}
            </Badge>
          </div>
          <LessonSettings
            key={'settings' + item.id}
            target={item.kind}
            targetId={item.id}
            courseId={id}
            earlier={earlier}
            quizzes={quizzes
              .filter((q) => !q.lessonId || earlier.some((e) => e.value === q.lessonId))
              .map((q) => ({
                value: q.id,
                label: localized(q.content.titles, locale, tree.defaultLocale)!,
              }))}
            rule={rule ? { ...rule, opensAt: rule.opensAt?.toISOString() ?? null } : undefined}
            task={item.kind === 'lesson' ? ((await task(db(), item.id)) ?? null) : undefined}
          />
          {active ? (
            <OwnerDiscussion
              key={'comments' + item.id}
              lessonId={item.id}
              rows={await db().transaction((tx) => thread(tx, person.id, item.id))}
            />
          ) : item.kind === 'lesson' ? (
            <Panel title={t('discussion')} icon={<MessagesSquare aria-hidden />}>
              <p className="text-base text-fg-3">{t(item.published ? 'discussionOff' : 'publishedOnly')}</p>
            </Panel>
          ) : null}
        </div>
      </div>
    );
  }
  async function overview() {
    const [finishers, percents, tasks] = await Promise.all([
      lessonFinishers(id),
      getCourseProgressRows(id),
      Promise.all(lessons.map(async (l) => ((await task(db(), l.id)) ? l.id : null))),
    ]);
    const percent = new Map(percents.map((p) => [p.userId, p.percent]));
    const pending = queueRows.filter((r) => r.latest && r.state === 'pending');
    return (
      <CourseOverview
        locale={locale}
        base={base}
        queue={queueRows}
        quizTitle={(quiz) => {
          const found = quizzes.find((x) => x.id === quiz);
          return found ? localized(found.content.titles, locale, tree.defaultLocale) : undefined;
        }}
        learners={learners.map((p) => ({ id: p.id, name: p.name, joined: p.joined, percent: percent.get(p.id) ?? 0 }))}
        lessons={lessons.map((l) => {
          const r = rules.find((x) => x.lessonId === l.id);
          return {
            id: l.id,
            chapter: l.chapter,
            chapterTitle: chapters.get(l.chapter) ?? '',
            title: l.title,
            published: l.published,
            finished: finishers.get(l.id) ?? 0,
            task: tasks.includes(l.id),
            waiting: pending.filter((x) => x.lessonId === l.id).length,
            rule: r
              ? { opensAt: r.opensAt, afterDays: r.afterDays, requiredLessons: r.requiredLessons, requiredQuiz: r.requiredQuiz }
              : undefined,
          };
        })}
      />
    );
  }
  function reviewsTab() {
    const shown = reviews.filter((r) => !r.hidden);
    const average = shown.length ? shown.reduce((n, r) => n + r.rating, 0) / shown.length : 0;
    return (
      <PageColumns
        asideLabel={t('rating')}
        aside={
          <Panel title={t('rating')} icon={<Star aria-hidden />}>
            <div className="flex items-center gap-4">
              <span className="num text-metric font-semibold text-fg">
                {shown.length ? number.format(Math.round(average * 10) / 10) : '–'}
              </span>
              <span className="flex flex-col gap-1">
                <Stars rating={Math.round(average)} label={t('stars', { rating: number.format(Math.round(average * 10) / 10) })} />
                <span className="text-sm text-fg-3">{t('reviewCount', { count: shown.length })}</span>
              </span>
            </div>
            <ul className="flex flex-col gap-2">
              {[5, 4, 3, 2, 1].map((n) => {
                const c = shown.filter((r) => r.rating === n).length;
                return (
                  <li key={n} className="flex items-center gap-3 text-sm">
                    <span className="num w-3 text-fg-2">{n}</span>
                    <Star aria-hidden className="size-3.5 fill-current text-warning" />
                    <Progress
                      value={shown.length ? (c * 100) / shown.length : 0}
                      size="sm"
                      aria-label={t('starsCount', { rating: n, count: c })}
                      className="flex-1"
                    />
                    <span className="num w-6 text-end text-fg-3">{c}</span>
                  </li>
                );
              })}
            </ul>
          </Panel>
        }
      >
        <Panel flush title={t('reviews')} count={reviews.length}>
          {reviews.length ? (
            <ul className="flex flex-col">
              {reviews.map((r) => (
                <li key={r.userId} className="flex items-start gap-3 border-b border-line px-5 py-4 last:border-b-0">
                  <Avatar name={r.name} decorative />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-fg">{r.name}</span>
                      <Stars rating={r.rating} label={t('stars', { rating: r.rating })} />
                      {r.hidden ? <Badge tone="warning">{t('hidden')}</Badge> : null}
                    </span>
                    {r.body ? (
                      <p dir="auto" className={cn('whitespace-pre-wrap break-words text-start text-base', r.hidden ? 'text-fg-3' : 'text-fg-2')}>{r.body}</p>
                    ) : null}
                  </div>
                  <SendButton
                    path="admin/reviews/moderate"
                    data={{ courseId: id, userId: r.userId, hidden: !r.hidden }}
                    label={t(r.hidden ? 'restore' : 'hide')}
                    name={r.name}
                    icon={r.hidden ? <Eye aria-hidden /> : <EyeOff aria-hidden />}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState art={art.certificate} title={t('noReviews')} description={t('noReviewsText')} />
          )}
        </Panel>
      </PageColumns>
    );
  }
  return (
    <Frame locale={locale} path={path} pageName={title}>
      <PageBar
        title={title}
        meta={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Badge tone={statusTone[tree.status]} dot>
              {t(`status.${tree.status}`)}
            </Badge>
            {t('courseLine', { learners: learners.length, lessons: lessons.length })}
            {role === 'owner' ? (
              <UiLink href={base + '?tab=reviews'} className="inline-flex items-center gap-1 text-fg-2 hover:text-fg hover:underline">
                <Star aria-hidden className="size-4 fill-current text-warning" />
                {average === null
                  ? t('reviewCount', { count: 0 })
                  : `${new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(average)} · ${t('reviewCount', { count: shownReviews.length })}`}
              </UiLink>
            ) : null}
          </span>
        }
        actions={
          <>
            {tab === 'roster' && admin ? (
              <LinkButton href={`/${locale}/admin/groups`} variant="secondary">
                <Users aria-hidden />
                {t('groups')}
              </LinkButton>
            ) : null}
            {tab !== 'settings' ? (
              <LinkButton href={base + '?tab=settings'} variant="secondary">
                <Settings2 aria-hidden />
                {t('settings')}
              </LinkButton>
            ) : null}
            {admin ? (
              <LinkButton href={`/${locale}/admin/courses/${id}`} variant="secondary">
                <Pencil aria-hidden />
                {t('editCourse')}
              </LinkButton>
            ) : null}
          </>
        }
      />
      <PageBody>
        {tab !== 'overview' ? (
          <nav aria-label={t('teachingTools')} className="-mb-1 flex flex-wrap items-center gap-2">
            <LinkButton size="sm" variant="ghost" href={base}>
              <ArrowLeft aria-hidden className="icon-dir" />
              {t('overview.title')}
            </LinkButton>
            <span aria-hidden className="text-fg-3">/</span>
            <span aria-current="page" className="text-sm font-semibold text-fg">
              {t(tab === 'curriculum' ? 'overview.setup' : tab)}
            </span>
          </nav>
        ) : null}
        {tab === 'queue' ? (
          <OwnerQueue rows={queueRows} view={q.view} locale={locale} />
        ) : tab === 'roster' ? (
          await roster()
        ) : tab === 'settings' ? (
          await settings()
        ) : tab === 'reviews' ? (
          reviewsTab()
        ) : tab === 'curriculum' ? (
          await editor()
        ) : (
          await overview()
        )}
      </PageBody>
    </Frame>
  );
}
