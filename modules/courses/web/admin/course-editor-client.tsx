'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Check, Circle, ClipboardCheck, Eye, EyeOff, FileText, GraduationCap, Languages, ListChecks, ListTree, MoreHorizontal, Bot, PenLine, Rocket } from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Cover,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  LinkButton,
  PageBar,
  PageBody,
  PageColumns,
  Panel,
  Tab,
  Tabs,
  TabsList,
  TabsPanel,
  art,
  cn,
  toast,
} from '@platform/ui';
import type { Locale } from '../../server/content';
import type { QuizInput } from '../../server/quiz-schema';
import { useErrorText } from '../lib/client';
import { LOCALES, hiddenLessons, pick, translationTitles, useCurriculum, type Tree } from './curriculum-store';
import { statusTone } from './courses-client';
import { CurriculumEditor } from './curriculum-client';
import dynamic from 'next/dynamic';
const Details = dynamic(() => import('./course-details').then((m) => m.Details));
const QuizManager = dynamic(() => import('./quizzes-client').then((m) => m.QuizManager));
import { SaveStatus } from './save-status';

const WritingPanel = dynamic(() => import('../../../ai-writing').then(module => module.WritingPanel));

export type AdminQuiz = QuizInput & { id: string; version: number };

function PublishDialog({
  open,
  onOpenChange,
  count,
  onPublish,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  count: number;
  onPublish: (all: boolean) => void;
}) {
  const t = useTranslations('courses.admin.editor');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{t('publishTitle')}</DialogTitle>
          <DialogDescription>{t('publishText', { count })}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-col gap-2">
          <Button variant="primary" size="lg" block onClick={() => onPublish(true)} art={art.launch}>
            {t('publishAll')}
          </Button>
          <Button variant="ghost" size="lg" block onClick={() => onPublish(false)}>
            {t('publishCourseOnly')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** What a learner will miss before the course is ready: each point met (a green check) or still open. */
function Readiness({ tree, quizzes, locale }: { tree: Tree; quizzes: number; locale: Locale }) {
  const t = useTranslations('courses.admin.editor.ready');
  const lessons = tree.sections.flatMap((s) => s.lessons);
  const written = lessons.filter((l) => (l.translations[tree.defaultLocale]?.blocks ?? []).length > 0).length;
  const hidden = hiddenLessons(tree).length;
  const number = new Intl.NumberFormat(locale);
  const items = [
    { key: 'cover', done: !!tree.coverId, text: t('cover') },
    { key: 'description', done: !!tree.translations[tree.defaultLocale]?.description?.trim(), text: t('description') },
    { key: 'written', done: lessons.length > 0 && written === lessons.length, text: t('written', { written: number.format(written), count: lessons.length }) },
    { key: 'published', done: lessons.length > 0 && hidden === 0, text: hidden ? t('drafts', { count: hidden }) : t('published') },
    { key: 'preview', done: lessons.some((l) => l.preview), text: t('preview') },
    { key: 'quiz', done: quizzes > 0, text: t('quiz') },
  ];
  const done = items.filter((i) => i.done).length;
  return (
    <Panel icon={<ClipboardCheck />} title={t('title')} count={t('count', { done: number.format(done), count: items.length })} info={t('info')}>
      {/* With every item done, a phone keeps just the title and its count. */}
      <ul className={cn('grid gap-x-6 gap-y-3 sm:grid-cols-2', done === items.length && 'max-sm:hidden')}>
        {items.map((i) => (
          <li key={i.key} className="flex min-w-0 items-center gap-3 text-base">
            <span
              aria-hidden
              className={
                i.done
                  ? 'flex size-6 shrink-0 items-center justify-center rounded-full bg-success-soft text-success [&_svg]:size-3.5'
                  : 'flex size-6 shrink-0 items-center justify-center rounded-full text-fg-3 [&_svg]:size-5'
              }
            >
              {i.done ? <Check strokeWidth={3} /> : <Circle />}
            </span>
            <span className={i.done ? 'min-w-0 text-fg' : 'min-w-0 text-fg-2'}>
              <span className="sr-only">{i.done ? t('done') : t('open')}: </span>
              {i.text}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function CourseEditor({
  locale,
  initial,
  quizzes,
  tab: initialTab,
  owner,
}: {
  locale: Locale;
  initial: Tree;
  quizzes: AdminQuiz[];
  owner: boolean;
  tab: 'details' | 'curriculum' | 'quizzes' | 'writing';
}) {
  const t = useTranslations('courses.admin');
  const teaching = useTranslations('learning');
  const errorText = useErrorText();
  const writingText = useTranslations('ai-writing');
  const [tab, setTab] = React.useState(initialTab);
  const [publishing, setPublishing] = React.useState(false);
  const store = useCurriculum(initial, {
    onError: (e) => toast.error(errorText(e)),
  });
  const { tree, commit, state } = store;
  const title =
    pick(translationTitles(tree.translations), locale, tree.defaultLocale) || tree.slug;
  const hidden = hiddenLessons(tree);

  async function publish(all: boolean) {
    setPublishing(false);
    const ok = await commit((tr) => ({
      ...tr,
      status: 'published',
      sections: all
        ? tr.sections.map((s) => ({ ...s, status: 'published', lessons: s.lessons.map((l) => ({ ...l, status: 'published' })) }))
        : tr.sections,
    }));
    if (ok) toast.success(t('editor.published'));
  }

  const lessonCount = tree.sections.reduce((n, sec) => n + sec.lessons.length, 0);
  const translated = LOCALES.filter((l) => tree.translations[l]?.title);
  return (
    <>
      <PageBar
        title={title}
        meta={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={statusTone[tree.status]} dot>
              {t(`status.${tree.status}`)}
            </Badge>
            <SaveStatus state={state} />
          </span>
        }
        actions={
          <>
            {tree.status === 'published' ? (
              <LinkButton variant="secondary" href={`/${locale}/courses/${tree.slug}`}>
                <Eye aria-hidden />
                <span className="max-sm:sr-only">{t('editor.preview')}</span>
              </LinkButton>
            ) : null}
            {tree.status === 'published' && tree.sections[0]?.lessons[0] ? (
              <LinkButton variant="primary" href={`/${locale}/admin/courses/${tree.id}/lessons/${tree.sections[0].lessons[0].id}`}>
                <PenLine aria-hidden />
                {t('editor.writeLessons')}
              </LinkButton>
            ) : null}
            {tree.status === 'published' ? (
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="secondary" size="icon" aria-label={t('editor.more')} />}>
                  <MoreHorizontal aria-hidden />
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem
                    onClick={async () => {
                      if (await commit((tr) => ({ ...tr, status: 'draft' }))) toast.success(t('editor.unpublished'));
                    }}
                  >
                    <EyeOff aria-hidden />
                    {t('editor.unpublish')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button variant="primary" art={art.launch} onClick={() => (hidden.length ? setPublishing(true) : publish(false))}>
                <Rocket aria-hidden />
                {t('editor.publish')}
              </Button>
            )}
          </>
        }
      />
      <PageBody>
        {tree.status === 'draft' ? <Alert tone="info" title={t('editor.draftCourse')} /> : null}
        {tree.status === 'archived' ? <Alert tone="warning" title={t('editor.archivedCourse')} /> : null}
        {tree.status === 'published' && hidden.length ? <Alert tone="warning" title={t('editor.draftWarning', { count: hidden.length })} /> : null}
        <PageColumns
          asideLabel={title}
          aside={
            <Panel className="gap-4">
              <Cover
                src={tree.coverId ? `/api/courses/media/${tree.coverId}` : undefined}
                title={title}
                className="-mx-5 -mt-5 aspect-video max-h-none rounded-t-lg max-lg:hidden"
              />
              <div className="flex flex-col gap-1">
                <p className="text-md font-semibold text-fg">{title}</p>
                <p className="flex text-sm text-fg-3">
                  <bdi dir="ltr" className="min-w-0 truncate">/courses/{tree.slug}</bdi>
                </p>
              </div>
              <ul className="flex flex-col gap-2.5 border-t border-line pt-4 text-base text-fg">
                {[
                  { icon: <ListTree />, text: t('editor.facts.chapterCount', { count: tree.sections.length }) },
                  { icon: <FileText />, text: t('editor.facts.lessonCount', { count: lessonCount }) },
                  {
                    icon: <EyeOff />,
                    text: hidden.length ? t('editor.facts.hiddenCount', { count: hidden.length }) : t('editor.facts.noHidden'),
                    warn: hidden.length > 0,
                  },
                  { icon: <ListChecks />, text: t('editor.facts.quizCount', { count: quizzes.length }) },
                  {
                    icon: <Languages />,
                    text: translated.map((l) => t(`languages.${l}`)).join(' · ') || t(`languages.${tree.defaultLocale}`),
                  },
                ].map((f, i) => (
                  <li key={i} className={f.warn ? 'flex items-center gap-3 text-warning' : 'flex items-center gap-3'}>
                    <span aria-hidden className="flex shrink-0 text-fg-3 [&_svg]:size-4">
                      {f.icon}
                    </span>
                    <span className="num min-w-0">{f.text}</span>
                  </li>
                ))}
              </ul>
              <div className="flex flex-col gap-2 border-t border-line pt-4">
                <LinkButton variant="secondary" block href={`/${locale}/admin/teaching/${tree.id}`}>
                  <GraduationCap aria-hidden />
                  {teaching('manage')}
                </LinkButton>
              </div>
            </Panel>
          }
        >
          <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="gap-5">
            <TabsList aria-label={title}>
              <Tab value="curriculum">
                <ListTree aria-hidden />
                {t('editor.curriculum')}
              </Tab>
              <Tab value="details">
                <FileText aria-hidden />
                {t('editor.details')}
              </Tab>
              <Tab value="quizzes">
                <ListChecks aria-hidden />
                {t('editor.quizzes')}
              </Tab>
              <Tab value="writing">
                <Bot aria-hidden />
                {writingText('tab')}
              </Tab>
            </TabsList>
            <TabsPanel value="curriculum">
              <div className="flex flex-col gap-5">
                <CurriculumEditor locale={locale} tree={tree} commit={commit} flush={store.flush} saving={state === 'saving'} />
                <Readiness tree={tree} quizzes={quizzes.length} locale={locale} />
              </div>
            </TabsPanel>
            <TabsPanel value="details">
              <Details locale={locale} tree={tree} commit={commit} />
            </TabsPanel>
            <TabsPanel value="writing">
              {tab === 'writing' && (
                <WritingPanel
                  locale={locale}
                  owner={owner}
                  courseId={tree.id}
                  language={tree.defaultLocale}
                  isDraft={tree.status === 'draft'}
                  lessons={tree.sections.flatMap((section) =>
                    section.lessons.map((lesson) => ({
                      id: lesson.id,
                      title: lesson.translations[tree.defaultLocale]?.title ?? lesson.id,
                    })),
                  )}
                />
              )}
            </TabsPanel>
            <TabsPanel value="quizzes">{tab === 'quizzes' && <QuizManager locale={locale} tree={tree} initial={quizzes} />}</TabsPanel>
          </Tabs>
        </PageColumns>
      </PageBody>
      <PublishDialog open={publishing} onOpenChange={setPublishing} count={hidden.length} onPublish={publish} />
    </>
  );
}
