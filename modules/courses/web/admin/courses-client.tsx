'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { BookOpen, ExternalLink, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Cover,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  NativeFormDialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLinkItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  Field,
  FieldError,
  FieldLabel,
  Fieldset,
  FieldsetLegend,
  InfoTip,
  Input,
  Ltr,
  PageBar,
  PageBody,
  Panel,
  Radio,
  RadioGroup,
  StatRow,
  StatTile,
  UiLink,
  art,
  toast,
} from '@platform/ui';
import type { Locale } from '../../server/content';
import { ApiError, call, useErrorText } from '../lib/client';
import { SortableList, SortableRow, move } from '../parts/sortable';
import { ViewSearch } from '../parts/view-search';

export type CourseRow = {
  id: string;
  slug: string;
  title: string;
  description: string;
  status: 'draft' | 'published' | 'archived';
  coverId: string | null;
  revision: number;
  chapters: number;
  lessons: number;
  learners: number;
  newLearners: number;
  /** The price as a card shows it ("Free", "$249"); none when billing has no row for it. */
  price: string | null;
};

export const statusTone = { draft: 'neutral', published: 'success', archived: 'warning' } as const;

/** A web address from a title: Latin letters and digits, single hyphens. */
export function slugify(title: string) {
  return title
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function NewCourseDialog({ locale, defaultLocale, languages }: { locale: Locale; defaultLocale: Locale; languages: Locale[] }) {
  const t = useTranslations('courses.admin');
  const errorText = useErrorText();
  const router = useRouter();
  const [title, setTitle] = React.useState('');
  const [slug, setSlug] = React.useState('');
  const [slugTouched, setSlugTouched] = React.useState(false);
  const [language, setLanguage] = React.useState<Locale>(defaultLocale);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const dialog = React.useRef<HTMLDialogElement>(null);
  const dialogId = React.useId();
  const effectiveSlug = slugTouched ? slug : slugify(title) || '';
  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (!SLUG.test(effectiveSlug)) {
      setError(t('create.slugHint'));
      return;
    }
    setPending(true);
    setError(null);
    try {
      const saved = await call<{ id: string }>('POST', '/api/admin/courses', {
        slug: effectiveSlug,
        status: 'draft',
        defaultLocale: language,
        coverId: null,
        translations: { [language]: { title: title.trim(), description: '' } },
        sections: [],
      });
      toast.success(t('create.created'));
      router.push(`/${locale}/admin/courses/${saved.id}`);
    } catch (e) {
      setError(errorText(e));
      setPending(false);
    }
  }
  return (
    <>
      <Button variant="primary" art={art.book} aria-haspopup="dialog" aria-controls={dialogId} onClick={() => dialog.current?.showModal()}>
        <Plus aria-hidden />
        {t('courses.new')}
      </Button>
      <NativeFormDialog dialogRef={dialog} id={dialogId} title={t('create.title')} description={t('create.text')}>
        <form onSubmit={create} className="flex flex-col gap-5">
          <DialogBody className="flex flex-col gap-5">
            <Field>
              <FieldLabel>{t('create.name')}</FieldLabel>
              <Input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} />
            </Field>
            <Field invalid={!!error}>
              <span className="flex items-center gap-1">
                <FieldLabel>{t('create.slug')}</FieldLabel>
                <InfoTip about={t('create.slug')}>{t('create.slugHint')}</InfoTip>
              </span>
              <Input
                value={effectiveSlug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value.toLowerCase());
                }}
                required
                maxLength={120}
                dir="ltr"
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
              />
              {error ? <FieldError match>{error}</FieldError> : null}
            </Field>
            <Fieldset>
              <span className="flex items-center gap-1">
                <FieldsetLegend>{t('create.language')}</FieldsetLegend>
                <InfoTip about={t('create.language')}>{t('create.languageHint')}</InfoTip>
              </span>
              <RadioGroup aria-label={t('create.language')} value={language} onValueChange={(v) => setLanguage(v as Locale)} className="flex flex-wrap gap-x-6 gap-y-2">
                {languages.map((l) => (
                  <label key={l} className="flex items-center gap-2 text-base text-fg">
                    <Radio value={l} aria-label={t(`languages.${l}`)} />
                    {t(`languages.${l}`)}
                  </label>
                ))}
              </RadioGroup>
            </Fieldset>
          </DialogBody>
          <DialogFooter>
            <Button type="submit" variant="primary" size="lg" block disabled={pending || !title.trim()}>
              {t('create.submit')}
            </Button>
          </DialogFooter>
        </form>
      </NativeFormDialog>
    </>
  );
}

export function DeleteCourseDialog({
  course,
  open,
  onOpenChange,
  onDeleted,
}: {
  course: { id: string; title: string; revision: number };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
}) {
  const t = useTranslations('courses.admin.courses');
  const errorText = useErrorText();
  const [pending, setPending] = React.useState(false);
  async function remove() {
    setPending(true);
    try {
      await call('DELETE', `/api/admin/courses/${course.id}?revision=${course.revision}`);
      toast.success(t('deleted'));
      onOpenChange(false);
      onDeleted();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setPending(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{t('deleteTitle', { title: course.title })}</DialogTitle>
          <DialogDescription>{t('deleteText')}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="danger" size="lg" block onClick={remove} disabled={pending}>
            <Trash2 aria-hidden />
            {t('deleteConfirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type View = 'all' | CourseRow['status'];

export function CourseManager({
  locale,
  initial,
  learners,
  newLearners,
  defaultLocale,
  languages,
}: {
  locale: Locale;
  initial: CourseRow[];
  learners: number;
  newLearners: number;
  defaultLocale: Locale;
  languages: Locale[];
}) {
  const t = useTranslations('courses.admin');
  const tc = useTranslations('courses.course');
  const errorText = useErrorText();
  const router = useRouter();
  const [rows, setRows] = React.useState(initial);
  const [query, setQuery] = React.useState('');
  const [view, setView] = React.useState<View>('all');
  const [deleting, setDeleting] = React.useState<CourseRow | null>(null);
  React.useEffect(() => setRows(initial), [initial]);
  const q = query.trim().toLocaleLowerCase();
  const counts = { all: rows.length, published: 0, draft: 0, archived: 0 };
  for (const r of rows) counts[r.status]++;
  const visible = rows.filter(
    (r) => (view === 'all' || r.status === view) && (!q || (r.title + ' ' + r.slug + ' ' + r.description).toLocaleLowerCase().includes(q)),
  );
  const sortable = view === 'all' && !q && rows.length > 1;
  const lessons = rows.reduce((n, r) => n + r.lessons, 0);
  const chapters = rows.reduce((n, r) => n + r.chapters, 0);
  const number = new Intl.NumberFormat(locale);

  async function reorder(from: number, to: number) {
    const previous = rows;
    const next = move(rows, from, to);
    setRows(next);
    try {
      await call('PUT', '/api/admin/courses/catalogue/order', { ids: next.map((r) => r.id) });
      toast.success(t('courses.reordered'));
    } catch (e) {
      setRows(previous);
      toast.error(errorText(e));
      if (e instanceof ApiError && e.status === 409) router.refresh();
    }
  }

  const editHref = (course: CourseRow) => `/${locale}/admin/courses/${course.id}`;
  const menu = (course: CourseRow) => (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="plain" size="icon-sm" aria-label={`${t('courses.columns.actions')}: ${course.title}`} />}>
        <MoreHorizontal aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLinkItem render={<UiLink href={editHref(course)} />}>
          <Pencil aria-hidden />
          {t('courses.edit')}
        </DropdownMenuLinkItem>
        {course.status === 'published' ? (
          <DropdownMenuLinkItem render={<UiLink href={`/${locale}/courses/${course.slug}`} />}>
            <ExternalLink aria-hidden />
            {t('courses.view')}
          </DropdownMenuLinkItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="danger" onClick={() => setDeleting(course)}>
          <Trash2 aria-hidden />
          {t('courses.delete')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  const badge = (course: CourseRow) => (
    <Badge tone={statusTone[course.status]} dot>
      {t(`status.${course.status}`)}
    </Badge>
  );
  // On a phone: the cover, then the name (two lines at most), its syllabus and its state with its
  // learners; the price and the ⋯ menu sit side by side at the row's end.
  const row = (course: CourseRow, handle: React.ReactNode | null) => (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-3 sm:grid-cols-[auto_minmax(0,1fr)_7rem_6rem_auto] xl:grid-cols-[auto_minmax(0,1fr)_7rem_6rem_6rem_auto] sm:gap-x-4 sm:px-5">
      <div className="flex items-center gap-1">
        {handle ? <span className="max-sm:hidden">{handle}</span> : sortable ? <span aria-hidden className="w-8 max-sm:hidden" /> : null}
        <Cover
          src={course.coverId ? `/api/courses/media/${course.coverId}` : undefined}
          title={course.title}
          description={course.description}
          // The first covers are the page's largest pictures: fetch them ahead of the scripts.
          priority={rows.indexOf(course) < 2}
          className="aspect-video max-h-none w-20 shrink-0 rounded-md sm:w-28"
        />
      </div>
      <div className="flex min-w-0 flex-col gap-0.5">
        <UiLink
          href={editHref(course)}
          dir="auto"
          className="line-clamp-2 rounded-xs text-base font-semibold text-fg outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring sm:truncate"
        >
          {course.title}
        </UiLink>
        <span className="truncate text-sm text-fg-3">
          {tc('syllabusMeta', { sections: course.chapters, lessons: course.lessons })}
          {/* Below 1280 px the learners column gives its room to the title; the count joins this line. */}
          <span className="num hidden sm:max-xl:inline"> · {t('courses.learnersShort', { count: course.learners })}</span>
        </span>
        <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-fg-3 sm:hidden">
          {badge(course)}
          <span className="num whitespace-nowrap">{t('courses.learnersShort', { count: course.learners })}</span>
        </span>
      </div>
      <span className="flex justify-center max-sm:hidden">{badge(course)}</span>
      <span className="num text-center text-base text-fg max-xl:hidden">
        <span className="sr-only">{t('courses.columns.learners')}: </span>
        {number.format(course.learners)}
      </span>
      <span className="num text-center text-base text-fg max-sm:hidden">
        <span className="sr-only">{t('courses.columns.price')}: </span>
        {course.price ?? '—'}
      </span>
      <div className="flex items-center justify-end gap-1">
        <span className="num text-base font-medium whitespace-nowrap text-fg sm:hidden">
          <span className="sr-only">{t('courses.columns.price')}: </span>
          {course.price ?? '—'}
        </span>
        {menu(course)}
      </div>
    </div>
  );

  const create = <NewCourseDialog locale={locale} defaultLocale={defaultLocale} languages={languages} />;
  const viewButton = (to: View) => <button type="button" onClick={() => setView(to)} aria-pressed={view === to} />;
  return (
    <>
      <PageBar title={t('courses.title')} count={t('courses.meta', { count: rows.length })} actions={rows.length ? create : undefined} />
      <PageBody>
        {rows.length ? (
          <>
            {/* On a phone the counts live in the views sheet; the list comes first. */}
            <StatRow className="max-sm:hidden xl:grid-cols-3">
              <StatTile
                art={art.book}
                label={t('courses.stats.published')}
                detail={t('courses.stats.publishedDetail', { drafts: counts.draft, archived: counts.archived })}
                value={number.format(counts.published)}
                render={viewButton('published')}
                className="text-start"
              />
              <StatTile
                art={art.people}
                label={t('courses.stats.learners')}
                detail={t.rich('courses.stats.learnersText', { count: newLearners, n: (chunks) => <Ltr>{chunks}</Ltr> })}
                value={number.format(learners)}
              />
              <StatTile
                label={t('courses.stats.lessons')}
                detail={t('courses.stats.lessonsText', { count: chapters })}
                value={number.format(lessons)}
              />
            </StatRow>
            <Panel
              flush
              icon={<BookOpen />}
              title={t('courses.list')}
              count={number.format(visible.length)}
              info={t('courses.reorderHint')}
              toolbar={
                <ViewSearch
                  label={t('courses.search')}
                  query={query}
                  onQueryChange={setQuery}
                  view={view}
                  onViewChange={setView}
                  viewsLabel={t('courses.views')}
                  filterLabel={t('courses.filter', { view: view === 'all' ? t('courses.all') : t(`status.${view}`) })}
                  views={(['all', 'published', 'draft', 'archived'] as const).map((v) => ({
                    value: v,
                    label: v === 'all' ? t('courses.all') : t(`status.${v}`),
                    count: number.format(counts[v]),
                  }))}
                />
              }
            >
              <div
                aria-hidden
                className="grid grid-cols-[auto_minmax(0,1fr)_7rem_6rem_auto] items-center gap-x-4 border-b border-line px-5 py-2 text-xs font-medium text-fg-3 max-sm:hidden xl:grid-cols-[auto_minmax(0,1fr)_7rem_6rem_6rem_auto]"
              >
                <span className={sortable ? 'w-37' : 'w-28'} />
                <span>{t('courses.columns.course')}</span>
                <span className="text-center">{t('courses.columns.status')}</span>
                <span className="text-center max-xl:hidden">{t('courses.columns.learners')}</span>
                <span className="text-center">{t('courses.columns.price')}</span>
                <span className="w-8" />
              </div>
              {visible.length === 0 ? (
                <EmptyState art={art.search} size="sm" title={t('courses.noMatch')} />
              ) : sortable ? (
                <SortableList ids={rows.map((r) => r.id)} onMove={reorder} label={(id) => rows.find((r) => r.id === id)?.title ?? ''}>
                  <ul aria-label={t('courses.title')} className="divide-y divide-line">
                    {rows.map((course) => (
                      <SortableRow key={course.id} id={course.id} label={t('courses.drag', { title: course.title })} className="bg-surface">
                        {(handle) => row(course, handle)}
                      </SortableRow>
                    ))}
                  </ul>
                </SortableList>
              ) : (
                <ul aria-label={t('courses.title')} className="divide-y divide-line">
                  {visible.map((course) => (
                    <li key={course.id}>{row(course, null)}</li>
                  ))}
                </ul>
              )}
            </Panel>
          </>
        ) : (
          <Panel>
            <EmptyState art={art.sprout} title={t('courses.empty')} description={t('courses.emptyText')} action={create} />
          </Panel>
        )}
      </PageBody>
      {deleting ? (
        <DeleteCourseDialog
          course={deleting}
          open
          onOpenChange={(o) => !o && setDeleting(null)}
          onDeleted={() => {
            setRows((r) => r.filter((x) => x.id !== deleting.id));
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}
