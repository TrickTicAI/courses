'use client';

import { direction } from '../../../../platform/i18n/locales';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, ChevronDown, FileText, PlayCircle, CornerDownRight, Eye, EyeOff, MoreHorizontal, Pencil, PenLine, Plus, Trash2, Upload } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLinkItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  Field,
  FieldDescription,
  FieldLabel,
  Input,
  UiLink,
  art,
  toast,
  cn,
} from '@platform/ui';
import type { Locale } from '../../server/content';
import { newId } from '../lib/client';
import { SortableList, SortableRow, move } from '../parts/sortable';
import { LOCALES, lessonTitle, pick, translationTitles, type Lesson, type Section, type Tree } from './curriculum-store';

type Commit = (change: (tree: Tree) => Tree) => Promise<boolean>;
type Titles = Partial<Record<Locale, string>>;

/** Rename a section or lesson in both languages; the main language is required. */
function RenameDialog({
  title,
  label,
  initial,
  defaultLocale,
  onSave,
  onClose,
}: {
  title: string;
  label: string;
  initial: Titles;
  defaultLocale: Locale;
  onSave: (titles: Titles) => void;
  onClose: () => void;
}) {
  const t = useTranslations('courses.admin');
  const [titles, setTitles] = React.useState<Titles>(initial);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <form
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            const clean = Object.fromEntries(LOCALES.flatMap((l) => (titles[l]?.trim() ? [[l, titles[l]!.trim()]] : [])));
            onSave(clean);
          }}
        >
          <DialogBody className="flex flex-col gap-4">
            {[defaultLocale, ...LOCALES.filter((l) => l !== defaultLocale)].map((l) => (
              <Field key={l}>
                <FieldLabel>
                  {label} · {t(`languages.${l}`)}
                </FieldLabel>
                <Input
                  value={titles[l] ?? ''}
                  onChange={(e) => setTitles((x) => ({ ...x, [l]: e.target.value }))}
                  required={l === defaultLocale}
                  maxLength={200}
                  dir={direction(l)}
                  lang={l}
                  placeholder={l === defaultLocale ? undefined : titles[defaultLocale]}
                  autoFocus={l === defaultLocale}
                />
                {l !== defaultLocale ? (
                  <FieldDescription>{t('inherits', { language: t(`languages.${defaultLocale}`), target: t(`languages.${l}`) })}</FieldDescription>
                ) : null}
              </Field>
            ))}
          </DialogBody>
          <DialogFooter>
            <Button type="submit" variant="primary" size="lg" block>
              {t('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ConfirmDialog({ title, text, action, onConfirm, onClose }: { title: string; text: string; action: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{text}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="danger" size="lg" block onClick={onConfirm}>
            <Trash2 aria-hidden />
            {action}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A one-line "add" form: a title field and its button. */
/**
 * Adding a chapter or a lesson: a quiet "+ Add …" line that opens into its
 * name field and button; open from the start where nothing exists yet, and it
 * stays open while the author adds several in a row.
 */
export function AddInline({ label, button, onAdd, open: initiallyOpen }: { label: string; button: string; onAdd: (title: string) => void; open?: boolean }) {
  const [value, setValue] = React.useState('');
  const [open, setOpen] = React.useState(!!initiallyOpen);
  if (!open)
    return (
      <Button variant="plain" size="sm" className="w-fit" onClick={() => setOpen(true)}>
        <Plus aria-hidden />
        {button}
      </Button>
    );
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!value.trim()) return;
        onAdd(value.trim());
        setValue('');
      }}
    >
      <Input aria-label={label} placeholder={label} value={value} onChange={(e) => setValue(e.target.value)} maxLength={200} className="min-w-0 flex-1 sm:max-w-sm" autoFocus={!initiallyOpen} />
      <Button type="submit" variant="secondary" disabled={!value.trim()} aria-label={button}>
        <Plus aria-hidden />
        <span className="max-sm:sr-only">{button}</span>
      </Button>
    </form>
  );
}

type Dialogs =
  | { kind: 'rename-section'; section: Section }
  | { kind: 'rename-lesson'; lesson: Lesson }
  | { kind: 'delete-section'; section: Section }
  | { kind: 'delete-lesson'; lesson: Lesson }
  | null;

export function CurriculumEditor({
  locale,
  tree,
  commit,
  flush,
  saving,
}: {
  locale: Locale;
  tree: Tree;
  commit: Commit;
  /** Resolves once every queued change is saved. */
  flush?: () => Promise<boolean>;
  /** Changes are on their way to the server. */
  saving?: boolean;
}) {
  const t = useTranslations('courses.admin');
  const router = useRouter();
  // A lesson added a moment ago may still be waiting in the save queue: open it only once saved,
  // or its editor would find no such lesson on the server.
  const openLesson = (href: string) => async (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!flush || !saving || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    if (await flush()) router.push(href);
  };
  const [dialog, setDialog] = React.useState<Dialogs>(null);
  // On a phone the chapters start folded but the first, so the outline fits on about a screen.
  const [collapsed, setCollapsed] = React.useState<Set<string>>(new Set());
  React.useEffect(() => {
    if (window.matchMedia('(max-width: 40rem)').matches) setCollapsed(new Set(tree.sections.slice(1).map((s) => s.id)));
    // Only on first render: later chapters the author adds stay open.
  }, []);
  const fallback = tree.defaultLocale;
  // New parts of a draft course are ready to go live with it; parts added to a
  // live course wait as drafts until the admin publishes them.
  const newStatus = tree.status === 'draft' ? 'published' : 'draft';
  const sectionTitle = (s: Section) => pick(s.titles, locale, fallback);

  const mapSection = (id: string, change: (s: Section) => Section) => (tr: Tree) => ({
    ...tr,
    sections: tr.sections.map((s) => (s.id === id ? change(s) : s)),
  });
  const mapLesson = (id: string, change: (l: Lesson) => Lesson) => (tr: Tree) => ({
    ...tr,
    sections: tr.sections.map((s) => ({ ...s, lessons: s.lessons.map((l) => (l.id === id ? change(l) : l)) })),
  });
  const saved = (message: string) => (ok: boolean) => ok && toast.success(message);

  function addSection(title: string) {
    commit((tr) => ({
      ...tr,
      sections: [...tr.sections, { id: newId(), status: newStatus, titles: { [fallback]: title }, lessons: [] }],
    }));
  }
  function addLesson(sectionId: string, title: string) {
    commit(
      mapSection(sectionId, (s) => ({
        ...s,
        lessons: [...s.lessons, { id: newId(), status: newStatus, preview: false, translations: { [fallback]: { title, blocks: [] } } }],
      })),
    );
  }
  function moveLessonTo(lesson: Lesson, target: string) {
    commit((tr) => ({
      ...tr,
      sections: tr.sections.map((s) =>
        s.id === target ? { ...s, lessons: [...s.lessons.filter((l) => l.id !== lesson.id), lesson] } : { ...s, lessons: s.lessons.filter((l) => l.id !== lesson.id) },
      ),
    })).then(saved(t('curriculum.changesSaved')));
  }

  const lessonRow = (section: Section, lesson: Lesson, index: number, handle: React.ReactNode) => {
    const title = lessonTitle(lesson, locale, fallback);
    const hidden = lesson.status === 'draft' || section.status === 'draft';
    const body = lesson.translations[fallback]?.blocks ?? [];
    const video = body.some((b) => b.type === 'video');
    return (
      <div className="flex items-center gap-2 py-2 ps-1 pe-2">
        {handle}
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-md bg-surface-2 text-fg-2 [&_svg]:size-4">
            {video ? <PlayCircle /> : <FileText />}
          </span>
          <UiLink
            href={`/${locale}/admin/courses/${tree.id}/lessons/${lesson.id}`}
            onClick={openLesson(`/${locale}/admin/courses/${tree.id}/lessons/${lesson.id}`)}
            className="min-w-0 rounded-xs text-base text-fg outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring sm:truncate"
          >
            {title}
          </UiLink>
          <span className="flex shrink-0 flex-wrap gap-1.5">
            {lesson.preview ? (
              <Badge tone="success">
                <Eye aria-hidden />
                <span className="sm:hidden">{t('curriculum.previewShort')}</span>
                <span className="max-sm:hidden">{t('curriculum.preview')}</span>
              </Badge>
            ) : null}
            {hidden ? (
              <Badge tone="neutral" dot>
                {t('status.draft')}
              </Badge>
            ) : null}
          </span>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="plain" size="icon-sm" aria-label={t('curriculum.lessonActions', { title })} />}>
            <MoreHorizontal aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuLinkItem render={<UiLink href={`/${locale}/admin/courses/${tree.id}/lessons/${lesson.id}`} />}>
              <PenLine aria-hidden />
              {t('curriculum.editLesson')}
            </DropdownMenuLinkItem>
            <DropdownMenuItem onClick={() => setDialog({ kind: 'rename-lesson', lesson })}>
              <Pencil aria-hidden />
              {t('curriculum.rename')}
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() =>
                commit(mapLesson(lesson.id, (l) => ({ ...l, status: l.status === 'draft' ? 'published' : 'draft' }))).then(saved(t('curriculum.changesSaved')))
              }
            >
              {lesson.status === 'draft' ? <Upload aria-hidden /> : <EyeOff aria-hidden />}
              {lesson.status === 'draft' ? t('curriculum.publish') : t('curriculum.unpublish')}
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => commit(mapLesson(lesson.id, (l) => ({ ...l, preview: !l.preview }))).then(saved(t('curriculum.changesSaved')))}
            >
              <Eye aria-hidden />
              {t('curriculum.preview')}
              {lesson.preview ? ' ✓' : ''}
            </DropdownMenuItem>
            {index > 0 ? (
              <DropdownMenuItem onClick={() => commit(mapSection(section.id, (s) => ({ ...s, lessons: move(s.lessons, index, index - 1) })))}>
                <ArrowUp aria-hidden />
                {t('curriculum.moveUp')}
              </DropdownMenuItem>
            ) : null}
            {index < section.lessons.length - 1 ? (
              <DropdownMenuItem onClick={() => commit(mapSection(section.id, (s) => ({ ...s, lessons: move(s.lessons, index, index + 1) })))}>
                <ArrowDown aria-hidden />
                {t('curriculum.moveDown')}
              </DropdownMenuItem>
            ) : null}
            {tree.sections
              .filter((s) => s.id !== section.id)
              .map((s) => (
                <DropdownMenuItem key={s.id} onClick={() => moveLessonTo(lesson, s.id)}>
                  <CornerDownRight aria-hidden className="icon-dir" />
                  {t('curriculum.moveTo', { section: sectionTitle(s) })}
                </DropdownMenuItem>
              ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="danger" onClick={() => setDialog({ kind: 'delete-lesson', lesson })}>
              <Trash2 aria-hidden />
              {t('curriculum.deleteLesson')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  };

  const sectionCard = (section: Section, index: number, handle: React.ReactNode) => {
    const title = sectionTitle(section);
    const open = !collapsed.has(section.id);
    return (
      <Card className="overflow-hidden">
        <div className={cn('flex items-center gap-2 bg-surface-2 py-2 ps-1 pe-5', open && 'border-b border-line')}>
          {handle}
          <h3 className="min-w-0 flex-1 text-base font-semibold text-fg">
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setCollapsed((c) => { const n = new Set(c); if (open) n.add(section.id); else n.delete(section.id); return n; })}
              className="flex w-full min-w-0 items-center gap-2 rounded-xs text-start outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="num shrink-0 text-fg-3">{String(index + 1).padStart(2, '0')}</span>
              <span className="min-w-0 flex-1 truncate">{title}</span>
              <span className="shrink-0 text-sm font-normal text-fg-3 max-sm:hidden">{t('curriculum.lessonCount', { count: section.lessons.length })}</span>
              <ChevronDown aria-hidden className={cn('size-4 shrink-0 text-fg-3 transition-transform duration-(--motion-base)', open && 'rotate-180')} />
            </button>
          </h3>
          {section.status === 'draft' ? (
            <Badge tone="neutral" dot>
              {t('status.draft')}
            </Badge>
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="plain" size="icon-sm" aria-label={t('curriculum.sectionActions', { title })} />}>
              <MoreHorizontal aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onClick={() => setDialog({ kind: 'rename-section', section })}>
                <Pencil aria-hidden />
                {t('curriculum.rename')}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() =>
                  commit(mapSection(section.id, (s) => ({ ...s, status: s.status === 'draft' ? 'published' : 'draft' }))).then(saved(t('curriculum.changesSaved')))
                }
              >
                {section.status === 'draft' ? <Upload aria-hidden /> : <EyeOff aria-hidden />}
                {section.status === 'draft' ? t('curriculum.publish') : t('curriculum.unpublish')}
              </DropdownMenuItem>
              {index > 0 ? (
                <DropdownMenuItem onClick={() => commit((tr) => ({ ...tr, sections: move(tr.sections, index, index - 1) }))}>
                  <ArrowUp aria-hidden />
                  {t('curriculum.moveUp')}
                </DropdownMenuItem>
              ) : null}
              {index < tree.sections.length - 1 ? (
                <DropdownMenuItem onClick={() => commit((tr) => ({ ...tr, sections: move(tr.sections, index, index + 1) }))}>
                  <ArrowDown aria-hidden />
                  {t('curriculum.moveDown')}
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="danger" onClick={() => setDialog({ kind: 'delete-section', section })}>
                <Trash2 aria-hidden />
                {t('curriculum.deleteSection')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {open && (
        <div className="flex flex-col gap-2 p-3">
          {section.lessons.length ? (
            <SortableList
              ids={section.lessons.map((l) => l.id)}
              label={(id) => lessonTitle(section.lessons.find((l) => l.id === id)!, locale, fallback)}
              onMove={(from, to) =>
                commit(mapSection(section.id, (s) => ({ ...s, lessons: move(s.lessons, from, to) }))).then(saved(t('curriculum.changesSaved')))
              }
            >
              <ul aria-label={title} className="flex flex-col divide-y divide-line">
                {section.lessons.map((lesson, i) => (
                  <SortableRow key={lesson.id} id={lesson.id} label={t('curriculum.drag', { title: lessonTitle(lesson, locale, fallback) })} className="bg-surface">
                    {(h) => lessonRow(section, lesson, i, h)}
                  </SortableRow>
                ))}
              </ul>
            </SortableList>
          ) : (
            <p className="px-2 py-1 text-sm text-fg-3">{t('curriculum.emptySection')}</p>
          )}
          <AddInline label={t('curriculum.lessonName')} button={t('curriculum.addLesson')} onAdd={(v) => addLesson(section.id, v)} open={!section.lessons.length} />
        </div>
        )}
      </Card>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      {tree.sections.length ? (
        <SortableList
          ids={tree.sections.map((s) => s.id)}
          label={(id) => sectionTitle(tree.sections.find((s) => s.id === id)!)}
          onMove={(from, to) => commit((tr) => ({ ...tr, sections: move(tr.sections, from, to) })).then(saved(t('curriculum.changesSaved')))}
        >
          <ol className="flex flex-col gap-4" aria-label={t('editor.curriculum')}>
            {tree.sections.map((section, i) => (
              <SortableRow key={section.id} id={section.id} label={t('curriculum.drag', { title: sectionTitle(section) })}>
                {(h) => sectionCard(section, i, h)}
              </SortableRow>
            ))}
          </ol>
        </SortableList>
      ) : (
        <EmptyState art={art.sprout} title={t('curriculum.empty')} description={t('curriculum.emptyText')} />
      )}
      <AddInline label={t('curriculum.sectionName')} button={t('curriculum.addSection')} onAdd={addSection} open={!tree.sections.length} />

      {dialog?.kind === 'rename-section' ? (
        <RenameDialog
          title={t('curriculum.renameSection')}
          label={t('curriculum.sectionName')}
          initial={dialog.section.titles}
          defaultLocale={fallback}
          onClose={() => setDialog(null)}
          onSave={(titles) => {
            setDialog(null);
            commit(mapSection(dialog.section.id, (s) => ({ ...s, titles }))).then(saved(t('curriculum.changesSaved')));
          }}
        />
      ) : null}
      {dialog?.kind === 'rename-lesson' ? (
        <RenameDialog
          title={t('curriculum.renameLesson')}
          label={t('curriculum.lessonName')}
          initial={translationTitles(dialog.lesson.translations)}
          defaultLocale={fallback}
          onClose={() => setDialog(null)}
          onSave={(titles) => {
            setDialog(null);
            commit(
              mapLesson(dialog.lesson.id, (l) => ({
                ...l,
                translations: Object.fromEntries(
                  LOCALES.flatMap((lang) => {
                    const existing = l.translations[lang];
                    const title = titles[lang];
                    if (!existing && !title) return [];
                    const next = { ...existing } as { title?: string; blocks?: unknown[] };
                    if (title) next.title = title;
                    else delete next.title;
                    return Object.keys(next).length ? [[lang, next]] : [];
                  }),
                ) as Lesson['translations'],
              })),
            ).then(saved(t('curriculum.changesSaved')));
          }}
        />
      ) : null}
      {dialog?.kind === 'delete-section' ? (
        <ConfirmDialog
          title={t('curriculum.deleteSectionTitle', { title: sectionTitle(dialog.section) })}
          text={t('curriculum.deleteSectionText', { count: dialog.section.lessons.length })}
          action={t('curriculum.deleteSection')}
          onClose={() => setDialog(null)}
          onConfirm={() => {
            setDialog(null);
            commit((tr) => ({ ...tr, sections: tr.sections.filter((s) => s.id !== dialog.section.id) })).then(saved(t('curriculum.changesSaved')));
          }}
        />
      ) : null}
      {dialog?.kind === 'delete-lesson' ? (
        <ConfirmDialog
          title={t('curriculum.deleteLessonTitle', { title: lessonTitle(dialog.lesson, locale, fallback) })}
          text={t('curriculum.deleteLessonText')}
          action={t('curriculum.deleteLesson')}
          onClose={() => setDialog(null)}
          onConfirm={() => {
            setDialog(null);
            commit((tr) => ({ ...tr, sections: tr.sections.map((s) => ({ ...s, lessons: s.lessons.filter((l) => l.id !== dialog.lesson.id) })) })).then(
              saved(t('curriculum.changesSaved')),
            );
          }}
        />
      ) : null}
    </div>
  );
}
