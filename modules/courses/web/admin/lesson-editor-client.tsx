'use client';
import { ProtectedEditor } from './protected-video';

import { direction } from '../../../../platform/i18n/locales';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import {
  ArrowDown,
  ArrowUp,
  Code2,
  Eye,
  FileDown,
  Heading,
  Image as ImageIcon,
  BookOpenText,
  Languages,
  PenLine,
  Settings2,
  Link2,
  List,
  Megaphone,
  MoreHorizontal,
  Pilcrow,
  Plus,
  Trash2,
  Upload as Upload01,
  Video,
} from 'lucide-react';
import {
  Alert,
  BlockCopyEditor,
  Badge,
  BuilderShell,
  type SchoolBrand,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  EmptyState,
  Field,
  FieldDescription,
  FieldError,
  FieldInline,
  FactList,
  FieldLabel,
  FileUpload,
  InfoTip,
  Input,
  LinkButton,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Tab,
  Tabs,
  TabsList,
  Textarea,
  art,
  cn,
  toast,
} from '@platform/ui';
import type { Block, Locale } from '../../server/content';
import { IMAGE_TYPES, MAX_UPLOAD, fileToBase64, newId, uploadMedia, useErrorText } from '../lib/client';
import { lessonText } from '../../shared/lesson-text';
import { Blocks } from '../content/blocks';
import { SortableList, SortableRow, move } from '../parts/sortable';
import { BLOCK_TYPES, blankBlock, blockProblem, normalize, pastedBlocks, type BlockType } from './blocks-model';
import { LOCALES, lessonTitle, translationTitles, pick, useCurriculum, type Lesson, type Tree } from './curriculum-store';
import { SaveStatus } from './save-status';
import { OutlineNav } from './outline-nav';

const ICONS: Record<BlockType, React.ReactNode> = {
  paragraph: <Pilcrow aria-hidden />,
  heading: <Heading aria-hidden />,
  list: <List aria-hidden />,
  image: <ImageIcon aria-hidden />,
  video: <Video aria-hidden />,
  link: <Link2 aria-hidden />,
  code: <Code2 aria-hidden />,
  callout: <Megaphone aria-hidden />,
  attachment: <FileDown aria-hidden />,
};
const FILE_TYPES = ['application/pdf', 'text/plain'];
const AUTOSAVE_MS = 1200;

function findLesson(tree: Tree, id: string) {
  for (const s of tree.sections) for (const l of s.lessons) if (l.id === id) return { section: s, lesson: l };
  return null;
}

function replaceLesson(tree: Tree, lesson: Lesson): Tree {
  return { ...tree, sections: tree.sections.map((s) => ({ ...s, lessons: s.lessons.map((l) => (l.id === lesson.id ? lesson : l)) })) };
}

function TypeMenuItems({ onPick }: { onPick: (type: BlockType) => void }) {
  const t = useTranslations('courses.admin.blocks');
  return (
    <>
      {BLOCK_TYPES.map((type) => (
        <DropdownMenuItem key={type} onClick={() => onPick(type)}>
          {ICONS[type]}
          {t(type)}
        </DropdownMenuItem>
      ))}
    </>
  );
}

function Upload({
  courseId,
  accept,
  acceptLabel,
  locale,
  replace,
  onUploaded,
}: {
  courseId: string;
  accept: string[];
  acceptLabel: string;
  locale: Locale;
  /** The block already has its file: offer one Replace button instead of an empty drop zone. */
  replace?: boolean;
  onUploaded: (media: { id: string; name: string }) => void;
}) {
  const t = useTranslations('courses.admin.blocks');
  const errorText = useErrorText();
  const [busy, setBusy] = React.useState(false);
  const [errors, setErrors] = React.useState<string[]>([]);
  const input = React.useRef<HTMLInputElement>(null);
  async function upload(file: File) {
    setBusy(true);
    try {
      const media = await uploadMedia(courseId, file, await fileToBase64(file));
      toast.success(t('uploaded'));
      onUploaded(media);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  if (replace)
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <input
          ref={input}
          type="file"
          hidden
          accept={accept.join(',')}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            if (!accept.includes(file.type) || file.size > MAX_UPLOAD) return setErrors([acceptLabel]);
            setErrors([]);
            void upload(file);
          }}
        />
        <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => input.current?.click()}>
          <Upload01 aria-hidden />
          {busy ? t('uploading') : t('replace')}
        </Button>
        <span className={cn('text-sm', errors.length ? 'text-danger' : 'text-fg-3')} role={errors.length ? 'alert' : undefined}>
          {acceptLabel}
        </span>
      </div>
    );
  return (
    <Field invalid={errors.length > 0}>
      <FieldLabel className="sr-only">{t('upload')}</FieldLabel>
      <FileUpload
        accept={accept}
        acceptLabel={acceptLabel}
        maxBytes={MAX_UPLOAD}
        files={[]}
        disabled={busy}
        locale={locale}
        onReject={setErrors}
        onFilesChange={async (files) => {
          const file = files[0];
          if (file) await upload(file);
        }}
      />
      {busy ? <FieldDescription>{t('uploading')}</FieldDescription> : null}
      {errors.map((m) => (
        <FieldError key={m} match>
          {m}
        </FieldError>
      ))}
    </Field>
  );
}

/** A block that is not running text (a picture, a video, code…): a quiet panel named by its kind. */
function BlockPanel({ type, children, className }: { type: BlockType; children: React.ReactNode; className?: string }) {
  const t = useTranslations('courses.admin.blocks');
  return (
    <div className={cn('flex flex-col gap-3 rounded-lg bg-surface-2 p-3 sm:p-4', className)}>
      <p className="flex items-center gap-2 text-xs font-semibold tracking-wide text-fg-3 uppercase [&_svg]:size-3.5">
        {ICONS[type]}
        {t(type)}
      </p>
      {children}
    </div>
  );
}

function BlockFields({
  lessonId,
  remove,
  block,
  lang,
  courseId,
  locale,
  onChange,
  onPaste,
}: {
  lessonId: string;
  remove: () => void;
  block: Block;
  lang: Locale;
  courseId: string;
  locale: Locale;
  onChange: (block: Block) => void;
  onPaste: (event: React.ClipboardEvent<HTMLTextAreaElement>) => void;
}) {
  const t = useTranslations('courses.admin.blocks');
  const errorWords = useTranslations('courses.admin.blockProblems');
  const dir = direction(lang);
  const problem = blockProblem(block);
  const text = { dir, lang } as const;
  switch (block.type) {
    case 'paragraph':
      return (
        <BlockCopyEditor appearance="bare" placeholder={t('paragraphPlaceholder')} label={t('text')} value={block.text} language={lang} direction={dir} onChange={text=>onChange({...block,text})} onPaste={onPaste} />
      );
    case 'heading':
      return (
        <Field invalid={problem === 'text'} className="pt-2">
          <FieldLabel className="sr-only">{t('text')}</FieldLabel>
          <Input
            appearance="bare"
            value={block.text}
            placeholder={t('heading')}
            onChange={(e) => onChange({ ...block, text: e.target.value })}
            maxLength={200}
            className={cn('h-auto py-1 font-semibold tracking-tight', block.level === 2 ? 'text-xl' : block.level === 3 ? 'text-lg' : 'text-md')}
            {...text}
          />
        </Field>
      );
    case 'list':
      return (
        <div className="flex">
          <ol aria-hidden className="flex shrink-0 flex-col py-1 ps-2 text-md leading-7 text-fg-3">
            {block.items.map((_, n) => (
              <li key={n} className="num h-7 w-5 text-end">
                {block.ordered ? `${n + 1}.` : '•'}
              </li>
            ))}
          </ol>
          <Field className="min-w-0 flex-1">
            <FieldLabel className="sr-only">{t('items')}</FieldLabel>
            <Textarea
              appearance="bare"
              rows={2}
              value={block.items.join('\n')}
              onChange={(e) => onChange({ ...block, items: e.target.value.split('\n').slice(0, 100) })}
              className="leading-7"
              {...text}
            />
          </Field>
        </div>
      );
    case 'image':
      return (
        <BlockPanel type="image">
          {block.assetId ? (
            <img src={`/api/courses/media/${block.assetId}`} alt={block.alt} className="max-h-80 w-full rounded-md object-cover" />
          ) : null}
          <Upload
            courseId={courseId}
            accept={IMAGE_TYPES}
            acceptLabel={t('imageTypes')}
            locale={locale}
            replace={!!block.assetId}
            onUploaded={(m) => onChange({ ...block, assetId: m.id })}
          />
          <Field>
            <span className="flex items-center gap-1">
              <FieldLabel>{t('alt')}</FieldLabel>
              <InfoTip about={t('alt')}>{t('altHint')}</InfoTip>
            </span>
            {/* Two lines that grow with the text, so the whole description shows on a phone too. */}
            <Textarea
              rows={2}
              value={block.alt}
              onChange={(e) => onChange({ ...block, alt: e.target.value.replace(/\n/g, ' ') })}
              maxLength={500}
              className="min-h-0 resize-none field-sizing-content"
              {...text}
            />
          </Field>
          {problem === 'upload' ? <p className="text-sm text-warning">{errorWords('upload')}</p> : null}
        </BlockPanel>
      );
    case 'video':
      return (
        <BlockPanel type="video">
          <ProtectedEditor lessonId={lessonId} locale={lang} src={block.src} change={src => onChange({ ...block, src })} remove={remove}>
          <Field invalid={!!block.src && problem === 'video'}>
            <FieldLabel>{t('videoUrl')}</FieldLabel>
            <Input
              value={block.src}
              onChange={(e) => onChange({ ...block, src: e.target.value })}
              type="url"
              inputMode="url"
              dir="ltr"
              placeholder="https://www.youtube.com/watch?v=…"
              maxLength={2048}
            />
            <FieldDescription>{t('videoHint')}</FieldDescription>
            {block.src && problem === 'video' ? <FieldError match>{errorWords('video')}</FieldError> : null}
          </Field>
        </ProtectedEditor>
        </BlockPanel>
      );
    case 'link':
      return (
        <BlockPanel type="link" className="sm:grid sm:grid-cols-2 sm:[&>p]:col-span-2">
          <Field invalid={problem === 'text'}>
            <FieldLabel>{t('linkText')}</FieldLabel>
            <Input value={block.text} onChange={(e) => onChange({ ...block, text: e.target.value })} maxLength={200} {...text} />
          </Field>
          <Field invalid={!!block.url && problem === 'url'}>
            <FieldLabel>{t('url')}</FieldLabel>
            <Input value={block.url} onChange={(e) => onChange({ ...block, url: e.target.value })} type="url" dir="ltr" maxLength={2048} />
            {block.url && problem === 'url' ? <FieldError match>{errorWords('url')}</FieldError> : null}
          </Field>
        </BlockPanel>
      );
    case 'code':
      return (
        <BlockPanel type="code">
          <Field invalid={problem === 'language'} className="sm:max-w-xs">
            <FieldLabel>{t('language')}</FieldLabel>
            <Input value={block.language} onChange={(e) => onChange({ ...block, language: e.target.value })} dir="ltr" maxLength={24} placeholder="js" />
          </Field>
          <Field>
            <FieldLabel className="sr-only">{t('code')}</FieldLabel>
            <Textarea rows={6} value={block.code} onChange={(e) => onChange({ ...block, code: e.target.value })} dir="ltr" spellCheck={false} className="font-mono text-sm" maxLength={16000} />
          </Field>
        </BlockPanel>
      );
    case 'callout': {
      const fill = block.tone === 'tip' ? 'bg-success-soft' : block.tone === 'warning' ? 'bg-warning-soft' : 'bg-info-soft';
      return (
        <div className={cn('rounded-lg p-2 sm:p-3', fill)}>
          <Field>
            <FieldLabel className="sr-only">{t('text')}</FieldLabel>
            <Textarea appearance="bare" rows={1} value={block.text} onChange={(e) => onChange({ ...block, text: e.target.value })} maxLength={16000} className="font-medium" {...text} />
          </Field>
        </div>
      );
    }
    case 'attachment':
      return (
        <BlockPanel type="attachment">
          <Upload
            courseId={courseId}
            accept={FILE_TYPES}
            acceptLabel={t('fileTypes')}
            locale={locale}
            replace={!!block.assetId}
            onUploaded={(m) => onChange({ ...block, assetId: m.id, label: block.label || m.name.slice(0, 200) })}
          />
          {block.assetId ? (
            <a href={`/api/courses/media/${block.assetId}`} className="w-fit text-sm text-brand-text underline">
              {t('attachment')}
            </a>
          ) : null}
          <Field invalid={!!block.assetId && problem === 'text'}>
            <FieldLabel>{t('label')}</FieldLabel>
            <Input value={block.label} onChange={(e) => onChange({ ...block, label: e.target.value })} maxLength={200} {...text} />
          </Field>
        </BlockPanel>
      );
  }
}

export function LessonEditor({ locale, brand, initial, lessonId }: { locale: Locale; brand: SchoolBrand; initial: Tree; lessonId: string }) {
  const courseText = useTranslations('courses');
  const t = useTranslations('courses.admin');
  const te = useTranslations('courses.errors');
  const errorText = useErrorText();
  const router = useRouter();
  const store = useCurriculum(initial, {
    onError: (e) => toast.error(errorText(e)),
    rebase: (latest, local) => {
      const mine = findLesson(local, lessonId);
      if (!mine || !findLesson(latest, lessonId)) return null;
      toast.info(t('lessonEditor.conflict'));
      return replaceLesson(latest, mine.lesson);
    },
  });
  const { tree } = store;
  const found = findLesson(tree, lessonId);
  const fallback = tree.defaultLocale;
  const [lang, setLang] = React.useState<Locale>(() => (found?.lesson.translations[locale]?.title ? locale : fallback));
  const [draftLanguage, setDraftLanguage] = React.useState<Locale | null>(null);
  const [view, setView] = React.useState<'write' | 'preview'>('write');
  const [confirmRemove, setConfirmRemove] = React.useState(false);
  const [keys, setKeys] = React.useState<Record<string, string[]>>(() => {
    const l = found!.lesson;
    return Object.fromEntries(LOCALES.map(locale => [locale, (l.translations[locale]?.blocks ?? []).map(() => newId())]));
  });
  const timer = React.useRef<number | undefined>(undefined);
  const [waiting, setWaiting] = React.useState(false);

  const schedule = React.useCallback(
    (now = false) => {
      window.clearTimeout(timer.current);
      const current = findLesson(store.current(), lessonId)?.lesson;
      if (!current) return;
      const base = current.translations[store.current().defaultLocale];
      const incomplete =
        !base?.title?.trim() || LOCALES.some((l) => (current.translations[l]?.blocks ?? []).some((b) => blockProblem(b)));
      setWaiting(incomplete);
      if (incomplete) return;
      if (now) {
        timer.current = undefined;
        void store.flush();
      }
      else
        timer.current = window.setTimeout(() => {
          timer.current = undefined;
          void store.flush();
        }, AUTOSAVE_MS);
    },
    [store, lessonId],
  );

  React.useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (timer.current !== undefined || store.state === 'saving') e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [store.state]);

  if (!found) {
    return <EmptyState headingLevel={1} art={art.search} title={t('curriculum.deleteLesson')} description={te('not_found')} />;
  }
  const { lesson, section } = found;
  const copy = lesson.translations[lang];
  const preview = lessonText(lesson.translations, lang, fallback);
  const blocks = copy?.blocks ?? (draftLanguage === lang ? preview.blocks : undefined);
  const isDefault = lang === fallback;
  const otherBodies = LOCALES.filter((l) => l !== lang && lesson.translations[l]?.blocks);
  const courseTitle = pick(
    translationTitles(tree.translations),
    locale,
    fallback,
  );
  const title = lessonTitle(lesson, locale, fallback);

  /** Change the lesson locally; text edits save after a pause, settings at once. */
  function change(fn: (l: Lesson) => Lesson, now = false) {
    store.edit((tr) => {
      const f = findLesson(tr, lessonId);
      return f ? replaceLesson(tr, fn(f.lesson)) : tr;
    });
    schedule(now);
  }
  function setBlocks(language: Locale, fn: (list: Block[]) => Block[], now = false) {
    change((l) => ({
      ...l,
      translations: { ...l.translations, [language]: { ...l.translations[language], blocks: fn(l.translations[language]?.blocks ?? l.translations[fallback]?.blocks ?? []) } },
    }), now);
  }
  function updateBlock(at: number, old: Block, next: Block) {
    if (next.type === 'video' && old.type === 'video') {
      for (const other of otherBodies) setBlocks(other, list => list.map(b => b.type === 'video' && b.id === old.id &&
        (!b.src || (b.src.startsWith('/api/video/') && b.src === old.src)) ? { ...b, src: next.src } : b));
    }
    setBlocks(lang, list => list.map((b, i) => i === at ? next : b),
      next.type === 'image' || next.type === 'attachment' || (next.type === 'video' && next.src.startsWith('/api/video/')));
  }
  function insert(at: number, added: Block[]) {
    const videos = added.filter((b) => b.type === 'video');
    setKeys((k) => {
      const next = { ...k, [lang]: [...k[lang].slice(0, at), ...added.map(() => newId()), ...k[lang].slice(at)] };
      if (videos.length) {
        for (const other of otherBodies) next[other] = [...k[other], ...videos.map(() => newId())];
      }
      return next;
    });
    setBlocks(lang, (list) => [...list.slice(0, at), ...added, ...list.slice(at)]);
    if (videos.length && otherBodies.length) {
      for (const other of otherBodies) setBlocks(other, (list) => [...list, ...videos]);
      toast.info(t('blocks.videoSynced'));
    }
  }
  function remove(at: number) {
    const gone = blocks?.[at];
    setKeys((k) => ({ ...k, [lang]: k[lang].filter((_, i) => i !== at) }));
    setBlocks(lang, (list) => list.filter((_, i) => i !== at));
    if (gone?.type === 'video') {
      for (const other of otherBodies) {
        const index = lesson.translations[other]!.blocks!.findIndex((b) => b.type === 'video' && b.id === gone.id);
        if (index < 0) continue;
        setKeys((k) => ({ ...k, [other]: k[other].filter((_, i) => i !== index) }));
        setBlocks(other, (list) => list.filter((_, i) => i !== index));
      }
    }
    schedule(true);
  }
  function reorder(from: number, to: number) {
    setKeys((k) => ({ ...k, [lang]: move(k[lang], from, to) }));
    setBlocks(lang, (list) => move(list, from, to), true);
  }
  function startTranslation() {
    const source = lesson.translations[fallback]?.blocks ?? [];
    setKeys((k) => ({ ...k, [lang]: source.map(() => newId()) }));
    // The inherited body stays in its original language until the author edits it.
    setDraftLanguage(lang);
  }
  function removeTranslation() {
    setConfirmRemove(false);
    setDraftLanguage(null);
    setKeys((k) => ({ ...k, [lang]: [] }));
    if (!copy) return;
    change((l) => {
      const translations = { ...l.translations };
      delete translations[lang];
      return { ...l, translations };
    }, true);
  }
  function paste(at: number, block: Block) {
    return (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
      const html = event.clipboardData.getData('text/html');
      const text = event.clipboardData.getData('text/plain');
      if (!html && !/\r?\n\s*\r?\n/.test(text)) return;
      const pasted = pastedBlocks(html, text);
      if (pasted.length < 2 && pasted[0]?.type === 'paragraph') return;
      event.preventDefault();
      const empty = block.type === 'paragraph' && !block.text.trim();
      if (empty) {
        setKeys((k) => ({ ...k, [lang]: k[lang].filter((_, i) => i !== at) }));
        setBlocks(lang, (list) => list.filter((_, i) => i !== at));
      }
      insert(empty ? at : at + 1, pasted);
      toast.info(t('lessonEditor.pasteSplit'));
    };
  }

  const blockList = blocks ?? [];
  const written = LOCALES.filter((l) => l === fallback || lesson.translations[l]?.title || lesson.translations[l]?.blocks);
  const number = new Intl.NumberFormat(locale);
  const words = blockList.reduce((n, b) => {
    const text = 'text' in b ? b.text : b.type === 'list' ? b.items.join(' ') : '';
    return n + (text.trim() ? text.trim().split(/\s+/).length : 0);
  }, 0);
  const blockKeys = keys[lang].length === blockList.length ? keys[lang] : blockList.map((_, i) => `${lang}-${i}`);

  /** A new lesson from the outline panel: saved first, then opened, so its editor finds it. */
  async function addLessonTo(sectionId: string, title: string) {
    const id = newId();
    const status = tree.status === 'draft' ? 'published' : 'draft';
    const ok = await store.commit((tr) => ({
      ...tr,
      sections: tr.sections.map((s) =>
        s.id === sectionId ? { ...s, lessons: [...s.lessons, { id, status, preview: false, translations: { [tr.defaultLocale]: { title, blocks: [] } } }] } : s,
      ),
    }));
    if (ok) router.push(`/${locale}/admin/courses/${tree.id}/lessons/${id}`);
  }
  const chapterNumber = tree.sections.findIndex((s) => s.id === section.id) + 1;
  const sectionTitle = pick(section.titles, locale, fallback);
  const dir = direction(lang);

  return (
    <BuilderShell
      brand={brand}
      pageName={courseText('meta.lessonEditor.title')}
      back={{ href: `/${locale}/admin/courses`, label: courseText('home.viewAll') }}
      titleLinkLabel={t('lessonEditor.backToCourse')}
      title={courseTitle}
      titleHref={`/${locale}/admin/courses/${tree.id}`}
      actions={
        tree.status === 'published' && lesson.status === 'published' && section.status === 'published' ? (
          <LinkButton variant="secondary" size="sm" href={`/${locale}/learn/${lesson.id}`} target="_blank" aria-label={t('lessonEditor.asLearner')}>
            <Eye aria-hidden />
            <span className="max-sm:sr-only">{t('lessonEditor.asLearner')}</span>
          </LinkButton>
        ) : null
      }
      outlineTitle={t('lessonEditor.outline')}
      outline={(close) => <OutlineNav locale={locale} tree={tree} current={lessonId} onNavigate={close} onAdd={addLessonTo} />}
      asideLabel={t('lessonEditor.settings')}
      aside={
        <div className="flex flex-col gap-6">
          <section aria-labelledby="lesson-settings" className="flex flex-col gap-1">
            <h2 id="lesson-settings" className="flex items-center gap-2 pb-2 text-sm font-semibold text-fg [&_svg]:size-4 [&_svg]:text-fg-2">
              <Settings2 aria-hidden />
              {t('lessonEditor.settings')}
            </h2>
            <div className="flex flex-col divide-y divide-line rounded-lg border border-line">
              <FieldInline className="items-center justify-between gap-3 px-3 py-2.5">
                <span className="flex items-center gap-1">
                  <FieldLabel>{t('lessonEditor.status')}</FieldLabel>
                  <InfoTip about={t('lessonEditor.status')}>{t('lessonEditor.statusHint')}</InfoTip>
                </span>
                <Switch
                  checked={lesson.status === 'published'}
                  onCheckedChange={(v) => change((l) => ({ ...l, status: v ? 'published' : 'draft' }), true)}
                />
              </FieldInline>
              <FieldInline className="items-center justify-between gap-3 px-3 py-2.5">
                <span className="flex items-center gap-1">
                  <FieldLabel>{t('lessonEditor.preview_flag')}</FieldLabel>
                  <InfoTip about={t('lessonEditor.preview_flag')}>{t('lessonEditor.previewHint')}</InfoTip>
                </span>
                <Switch checked={lesson.preview} onCheckedChange={(v) => change((l) => ({ ...l, preview: v }), true)} />
              </FieldInline>
            </div>
            {section.status === 'draft' ? <Alert tone="info" title={t('blockProblems.sectionDraft')} className="mt-2" /> : null}
          </section>
          <section aria-labelledby="lesson-facts" className="flex flex-col gap-3">
            <h2 id="lesson-facts" className="flex items-center gap-2 text-sm font-semibold text-fg [&_svg]:size-4 [&_svg]:text-fg-2">
              <BookOpenText aria-hidden />
              {t('lessonEditor.facts.title')}
            </h2>
            <FactList
              className="grid-cols-[minmax(0,7rem)_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm"
              items={[
                { label: t('lessonEditor.facts.chapter'), value: <span className="line-clamp-1">{sectionTitle}</span> },
                { label: t('lessonEditor.facts.blocks'), value: <span className="num">{number.format(blockList.length)}</span> },
                { label: t('lessonEditor.facts.words'), value: <span className="num">{number.format(words)}</span> },
                { label: t('lessonEditor.facts.minutes'), value: <span className="num">{t('lessonEditor.facts.minutesValue', { count: Math.max(1, Math.round(words / 200)) })}</span> },
              ]}
            />
          </section>
          <section aria-labelledby="lesson-languages" className="flex flex-col gap-3">
            <h2 id="lesson-languages" className="flex items-center gap-2 text-sm font-semibold text-fg [&_svg]:size-4 [&_svg]:text-fg-2">
              <Languages aria-hidden />
              {t('lessonEditor.facts.languages')}
              <span className="num ms-auto text-xs font-medium text-fg-3">
                {t('lessonEditor.facts.written', { count: written.length, total: LOCALES.length })}
              </span>
            </h2>
            <ul className="flex flex-wrap gap-1.5">
              {LOCALES.map((l) => (
                <li key={l}>
                  <button
                    type="button"
                    onClick={() => setLang(l)}
                    aria-pressed={l === lang}
                    className={cn(
                      'inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium outline-none transition-colors duration-(--motion-fast) focus-visible:ring-2 focus-visible:ring-ring',
                      l === lang ? 'bg-brand-soft text-on-brand-soft' : 'bg-surface-2 text-fg-2 hover:text-fg',
                    )}
                  >
                    <span aria-hidden className={cn('size-1.5 rounded-full', written.includes(l) ? 'bg-success' : 'bg-line-strong')} />
                    {t(`languages.${l}`)}
                  </button>
                </li>
              ))}
            </ul>
          </section>
          {!isDefault && (blocks || copy?.title) ? (
            <Button variant="danger-ghost" size="sm" className="w-fit self-center" onClick={() => setConfirmRemove(true)}>
              <Trash2 aria-hidden />
              {t('lessonEditor.removeTranslation', { language: t(`languages.${lang}`) })}
            </Button>
          ) : null}
        </div>
      }
    >
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-5 sm:px-6 lg:py-8">
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          {waiting ? <Alert tone="warning" title={t('blockProblems.waiting')} /> : null}

          <article data-slot="lesson-sheet" className="flex flex-1 flex-col overflow-clip rounded-xl border border-line bg-surface shadow-control">
            {/* The sheet's own header: the language at the start, Write and Preview centred over the sheet they switch, the save state at the end. */}
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-b border-line bg-surface-2/50 px-3 py-2 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
              <div className="flex min-w-0 items-center gap-2">
                <Languages aria-hidden className="size-4 shrink-0 text-fg-3" />
                <Select
                  items={LOCALES.map((l) => ({ value: l, label: t(`languages.${l}`) }))}
                  value={lang}
                  onValueChange={(v) => setLang(v as Locale)}
                >
                  <SelectTrigger aria-label={t('language')} className="w-auto min-w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LOCALES.map((l) => (
                      <SelectItem key={l} value={l}>
                        <span className="flex w-full items-center justify-between gap-3">
                          {t(`languages.${l}`)}
                          {l === fallback ? (
                            <Badge tone="brand">{t('defaultBadge')}</Badge>
                          ) : written.includes(l) ? (
                            <Badge tone="success">{t('lessonEditor.translated')}</Badge>
                          ) : (
                            <Badge>{t('lessonEditor.notTranslated')}</Badge>
                          )}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Tabs value={view} onValueChange={(v) => setView(v as 'write' | 'preview')} className="max-md:col-span-2 max-md:row-start-2 max-md:justify-self-center">
                <TabsList aria-label={title}>
                  <Tab value="write">
                    <PenLine aria-hidden />
                    {t('lessonEditor.write')}
                  </Tab>
                  <Tab value="preview">
                    <Eye aria-hidden />
                    {t('lessonEditor.preview')}
                  </Tab>
                </TabsList>
              </Tabs>
              <span className="flex min-w-0 items-center justify-end gap-2 text-sm text-fg-3 max-md:col-start-2 max-md:row-start-1">
                <SaveStatus state={waiting ? 'idle' : store.state} onRetry={() => schedule(true)} />
              </span>
            </div>
            <div className="flex flex-1 flex-col gap-6 px-4 py-6 sm:py-10 sm:ps-20 sm:pe-10">
              <header className="flex flex-col gap-2">
                <p className="text-sm font-medium text-brand-text">
                  <span className="line-clamp-1">{t('lessonEditor.chapter', { number: chapterNumber, title: sectionTitle })}</span>
                </p>
                {view === 'preview' ? (
                  <h2 lang={preview.titleLocale} dir={direction(preview.titleLocale)} className="text-2xl font-semibold tracking-tight text-fg">
                    {preview.title}
                  </h2>
                ) : (
                  <Field invalid={isDefault && !copy?.title?.trim()}>
                    <FieldLabel className="sr-only">{t('lessonEditor.titleLabel')}</FieldLabel>
                    <Textarea
                      appearance="bare"
                      rows={1}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.preventDefault();
                      }}
                      value={copy?.title ?? ''}
                      placeholder={isDefault ? t('lessonEditor.titleLabel') : lesson.translations[fallback]?.title}
                      onChange={(e) =>
                        change((l) => {
                          const next: { title?: string; blocks?: Block[] } = { ...l.translations[lang], title: e.target.value };
                          if (!isDefault && !e.target.value) delete next.title;
                          return { ...l, translations: { ...l.translations, [lang]: next } };
                        })
                      }
                      maxLength={200}
                      dir={dir}
                      lang={lang}
                      className="-mx-2 py-1 text-2xl leading-tight font-semibold tracking-tight sm:text-3xl"
                    />
                  </Field>
                )}
              </header>

              {view === 'preview' ? (
                <Blocks contentLocale={preview.blocksLocale} blocks={normalize(preview.blocks.filter((b) => !blockProblem(b)))} title={preview.title} />
              ) : !isDefault && !blocks ? (
                <div className="flex flex-col items-start gap-3 rounded-lg bg-surface-2 p-5">
                  <p className="text-base text-fg-2">
                    {t('lessonEditor.translateText', { language: t(`languages.${lang}`), fallback: t(`languages.${fallback}`) })}
                  </p>
                  <Button variant="secondary" onClick={startTranslation}>
                    <Languages aria-hidden />
                    {t('lessonEditor.translate', { language: t(`languages.${lang}`) })}
                  </Button>
                </div>
              ) : (
                <>
                  {blockList.length ? (
                    <SortableList ids={blockKeys} onMove={reorder} label={(key) => t(`blocks.${blockList[blockKeys.indexOf(key)]?.type ?? 'paragraph'}`)}>
                      <ol className="-ms-2 flex flex-col gap-2 sm:-ms-18" aria-label={t('lessonEditor.blocks')}>
                        {blockList.map((block, i) => (
                          <SortableRow key={blockKeys[i]} id={blockKeys[i]!} label={t('blocks.drag', { type: t(`blocks.${block.type}`) })}>
                            {(handle) => (
                              <div className="group/block grid grid-cols-[2rem_minmax(0,1fr)] items-start gap-1 sm:grid-cols-[4.5rem_minmax(0,1fr)]">
                                <div className="flex items-center justify-end gap-0.5 pt-1 opacity-100 transition-opacity duration-(--motion-fast) sm:opacity-35 sm:group-hover/block:opacity-100 sm:group-focus-within/block:opacity-100 pointer-coarse:opacity-100">
                                  <span className="max-sm:hidden">{handle}</span>
                                  <DropdownMenu>
                                    <DropdownMenuTrigger
                                      render={<Button variant="plain" size="icon-sm" aria-label={`${t('blocks.' + block.type)} ${i + 1}`} />}
                                    >
                                      <MoreHorizontal aria-hidden />
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent>
                                      {i > 0 ? (
                                        <DropdownMenuItem onClick={() => reorder(i, i - 1)}>
                                          <ArrowUp aria-hidden />
                                          {t('blocks.moveUp')}
                                        </DropdownMenuItem>
                                      ) : null}
                                      {i < blockList.length - 1 ? (
                                        <DropdownMenuItem onClick={() => reorder(i, i + 1)}>
                                          <ArrowDown aria-hidden />
                                          {t('blocks.moveDown')}
                                        </DropdownMenuItem>
                                      ) : null}
                                      {block.type === 'list' ? (
                                        <>
                                          <DropdownMenuCheckboxItem
                                            checked={block.ordered}
                                            onCheckedChange={(v) => setBlocks(lang, (list) => list.map((b, j) => (j === i && b.type === 'list' ? { ...b, ordered: v } : b)))}
                                          >
                                            {t('blocks.ordered')}
                                          </DropdownMenuCheckboxItem>
                                          <DropdownMenuSeparator />
                                        </>
                                      ) : null}
                                      {block.type === 'heading' || block.type === 'callout' ? (
                                        <>
                                          <DropdownMenuGroup>
                                            <DropdownMenuLabel>{t(block.type === 'heading' ? 'blocks.level' : 'blocks.tone')}</DropdownMenuLabel>
                                            <DropdownMenuRadioGroup
                                              value={block.type === 'heading' ? String(block.level) : block.tone}
                                              onValueChange={(v) =>
                                                setBlocks(lang, (list) =>
                                                  list.map((b, j) =>
                                                    j !== i ? b : b.type === 'heading' ? { ...b, level: Number(v) as 2 | 3 | 4 } : b.type === 'callout' ? { ...b, tone: v as 'info' | 'tip' | 'warning' } : b,
                                                  ),
                                                )
                                              }
                                            >
                                              {(block.type === 'heading' ? (['2', '3', '4'] as const) : (['info', 'tip', 'warning'] as const)).map((v) => (
                                                <DropdownMenuRadioItem key={v} value={v}>
                                                  {t(block.type === 'heading' ? `blocks.levels.${v}` : `blocks.tones.${v}`)}
                                                </DropdownMenuRadioItem>
                                              ))}
                                            </DropdownMenuRadioGroup>
                                          </DropdownMenuGroup>
                                          <DropdownMenuSeparator />
                                        </>
                                      ) : null}
                                      <DropdownMenuSub>
                                        <DropdownMenuSubTrigger>
                                          <Plus aria-hidden />
                                          {t('blocks.insertBelow')}
                                        </DropdownMenuSubTrigger>
                                        <DropdownMenuSubContent>
                                          <TypeMenuItems onPick={(type) => insert(i + 1, [blankBlock(type, newId)])} />
                                        </DropdownMenuSubContent>
                                      </DropdownMenuSub>
                                      <DropdownMenuSeparator />
                                      <DropdownMenuItem variant="danger" onClick={() => remove(i)}>
                                        <Trash2 aria-hidden />
                                        {t('blocks.remove')}
                                      </DropdownMenuItem>
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                </div>
                                <div className="min-w-0 -ms-1 sm:-ms-2">
                                  <BlockFields
                                    lessonId={lessonId}
                                    remove={() => remove(i)}
                                    block={block}
                                    lang={lang}
                                    courseId={tree.id}
                                    locale={locale}
                                    onPaste={paste(i, block)}
                                    onChange={(next) => updateBlock(i, block, next)}
                                  />
                                </div>
                              </div>
                            )}
                          </SortableRow>
                        ))}
                      </ol>
                    </SortableList>
                  ) : (
                    <p className="text-md text-fg-3">{t('lessonEditor.empty')}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-2 border-t border-line pt-5">
                    <DropdownMenu>
                      <DropdownMenuTrigger render={<Button variant="secondary" className="w-fit" />}>
                        <Plus aria-hidden />
                        {t('lessonEditor.addBlock')}
                      </DropdownMenuTrigger>
                      <DropdownMenuContent>
                        <TypeMenuItems onPick={(type) => insert(blockList.length, [blankBlock(type, newId)])} />
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </>
              )}
            </div>
          </article>
        </div>

      </div>
      <Dialog open={confirmRemove} onOpenChange={setConfirmRemove}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{t('lessonEditor.removeTranslationTitle', { language: t(`languages.${lang}`) })}</DialogTitle>
            <DialogDescription>
              {t('lessonEditor.removeTranslationText', { language: t(`languages.${lang}`), fallback: t(`languages.${fallback}`) })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="danger" size="lg" block onClick={removeTranslation}>
              <Trash2 aria-hidden />
              {t('lessonEditor.removeTranslation', { language: t(`languages.${lang}`) })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </BuilderShell>
  );
}
