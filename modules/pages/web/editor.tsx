'use client';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  ChevronRight,
  AlignLeft,
  Eye,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  LayoutGrid,
  MessageCircleQuestion,
  MoreHorizontal,
  MousePointerClick,
  Plus,
  Quote,
  Save,
  PanelTop,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import {
  Alert,
  Badge,
  BrandStyle,
  Button,
  ButtonGroup,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  EmptyState,
  Field,
  FieldGrid,
  FieldLabel,
  InfoTip,
  Input,
  LinkButton,
  Ltr,
  Panel,
  Stage,
  Textarea,
  art,
  cn,
  directionFor,
  toast,
} from '@platform/ui';
import { newId } from '../../../platform/http/browser-id';
import { api } from '../../../platform/http/client';
import { call, origin } from '../../../platform/http/browser';
import { SortableList, SortableRow, move } from '../../../platform/frame/sortable';
import { pagePath, type PageDocument } from '../model';
import { kinds } from '../sections';
import dynamic from 'next/dynamic';
import type { ReactNode } from 'react';
// The live preview loads after the editor: it is not part of the page's first script.
const PageSurface = dynamic(() => import('./surface').then((m) => m.PageSurface), { ssr: false });
type Section = PageDocument['sections'][number];
type Kind = Section['kind'];
export type PageState = 'new' | 'draft' | 'published' | 'changed';

const kindIcon: Record<Kind, LucideIcon> = {
  hero: PanelTop,
  text: AlignLeft,
  image: ImageIcon,
  courses: LayoutGrid,
  quote: Quote,
  faq: MessageCircleQuestion,
  cta: MousePointerClick,
};
const stateTone = { new: 'neutral', draft: 'neutral', published: 'success', changed: 'warning' } as const;
/** The width the preview draws the page at before it is scaled into its column, like a laptop window. */
const PAGE_WIDTH = 1024;

/** The page as visitors will see it, drawn at a laptop's width and scaled to fit its column. */
function LivePreview({ children, address, brandColor }: { children: ReactNode; address: string; brandColor: string }) {
  const t = useTranslations('pages');
  // Visitors see the school's own colour, also where the owner pages use a neutral one.
  const scope = 'page-preview-' + useId().replace(/[^\w-]/g, '');
  const box = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(0.5);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setZoom(el.clientWidth / PAGE_WIDTH);
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, []);
  return (
    <Stage label={t('livePreview')} className="w-full">
      <div className="w-full overflow-clip rounded-lg bg-surface shadow-card ring-1 ring-line">
        <div className="flex items-center gap-3 border-b border-line bg-surface-2 px-4 py-2.5">
          <span aria-hidden className="flex gap-1.5">
            <span className="size-2.5 rounded-full bg-line-strong" />
            <span className="size-2.5 rounded-full bg-line-strong" />
            <span className="size-2.5 rounded-full bg-line-strong" />
          </span>
          <span className="min-w-0 flex-1 truncate rounded-full bg-surface px-3 py-1 text-center text-xs text-fg-3">
            <Ltr>{address}</Ltr>
          </span>
        </div>
        {/* A picture of the page, not a second copy of it: hidden from assistive technology and not clickable. */}
        <BrandStyle color={brandColor} scope={'#' + scope} />
        <div ref={box} id={scope} aria-hidden inert className="max-h-180 overflow-y-auto overflow-x-clip bg-canvas">
          <div style={{ width: PAGE_WIDTH, zoom }}>{children}</div>
        </div>
      </div>
    </Stage>
  );
}

export function PageEditor({
  locale,
  slug: initialSlug,
  initial,
  initialTitle,
  revision: initialRevision,
  state,
  courseCount,
  coursesSlot,
  brandColor,
}: {
  locale: string;
  slug: string;
  initial?: PageDocument;
  initialTitle: string;
  revision: number;
  state: PageState;
  courseCount: number;
  coursesSlot: ReactNode;
  brandColor: string;
}) {
  const t = useTranslations('pages');
  const courseHome = useTranslations('courses.home');
  const router = useRouter();
  const [slug, setSlug] = useState(initialSlug);
  const [revision, setRevision] = useState(initialRevision);
  const [page, setPage] = useState<PageDocument>(initial ?? { title: initialTitle, searchTitle: '', description: '', sections: [] });
  const [open, setOpen] = useState<string>(() => initial?.sections[0]?.id ?? 'page');
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const dir = directionFor(locale);
  const dialogScope = 'page-full-preview-' + useId().replace(/[^\w-]/g, '');
  const section = page.sections.find((s) => s.id === open);
  const label = (s: Section) => t('kind.' + s.kind);
  function patch(id: string, values: Partial<Section>) {
    setPage((p) => ({ ...p, sections: p.sections.map((s) => (s.id === id ? { ...s, ...values } : s)) }));
  }
  function add(kind: Kind) {
    const id = newId();
    setPage((p) => ({ ...p, sections: [...p.sections, { id, kind, heading: '', text: '', label: '', url: '' }] }));
    setOpen(id);
  }
  function remove(id: string) {
    const index = page.sections.findIndex((s) => s.id === id);
    const rest = page.sections.filter((s) => s.id !== id);
    setPage({ ...page, sections: rest });
    setOpen(rest[Math.max(0, index - 1)]?.id ?? 'page');
  }
  async function save(publish: boolean) {
    setBusy(true);
    setError('');
    try {
      const response = await call(api(origin()).api.admin.pages.draft.$put({ json: { locale, slug, revision, document: page, publish } }));
      if (!response.ok) {
        setError(t(response.code === 'stale_revision' ? 'stale' : 'invalid'));
        return;
      }
      setRevision(response.data.revision);
      toast.success(t(publish ? 'published' : 'saved'));
      if (!initialSlug) router.replace('/' + locale + '/admin/pages?page=' + slug);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }
  const address = (slug ? pagePath(slug) : '/p/…') || '/';
  const surface = (
    <PageSurface
      browseLabel={courseHome('browse')}
      page={page}
      home={slug === 'home'}
      locale={locale}
      courseCount={courseCount}
      coursesSlot={coursesSlot}
      preview
    />
  );
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        {slug !== 'home' ? (
          <span className="text-sm text-fg-3">
            <Ltr>{address}</Ltr>
          </span>
        ) : null}
        {state === 'published' || state === 'changed' ? (
          <LinkButton variant="plain" size="sm" href={'/' + locale + pagePath(slug)} target="_blank">
            <ExternalLink aria-hidden />
            {t('view')}
          </LinkButton>
        ) : null}
        {/* Saving a draft and looking at it share one capsule; publishing stands apart as the main step. */}
        <div className="flex w-full flex-col gap-2 sm:ms-auto sm:w-auto sm:flex-row sm:items-center">
          {/* The save state sits with the buttons that change it. */}
          <Badge tone={stateTone[state]} dot className="self-center sm:me-1">
            {t('state.' + state)}
          </Badge>
          <ButtonGroup className="max-sm:order-last max-sm:grid max-sm:grid-cols-2">
            <Button variant="secondary" disabled={busy} onClick={() => save(false)}>
              <Save aria-hidden />
              {t('save')}
            </Button>
            <Button variant="secondary" onClick={() => setPreview(true)} aria-expanded={preview}>
              <Eye aria-hidden />
              {t('preview')}
            </Button>
          </ButtonGroup>
          <Button variant="primary" disabled={busy} onClick={() => save(true)}>
            {t('publish')}
          </Button>
        </div>
      </div>
      {error && <Alert title={error} tone="danger" />}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,25rem)_minmax(0,1fr)]">
        <fieldset disabled={busy} className="flex min-w-0 flex-col gap-5">
          <Panel flush icon={<LayoutGrid />} title={t('sections')} count={page.sections.length}>
            <div className="flex flex-col gap-1 p-2">
              <button
                type="button"
                aria-pressed={open === 'page'}
                onClick={() => setOpen('page')}
                className={cn(
                  'flex items-center gap-3 rounded-md px-2.5 py-2 text-start outline-none transition-colors duration-(--motion-fast)',
                  'hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-surface-2 aria-pressed:ring-1 aria-pressed:ring-line',
                )}
              >
                <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-md bg-surface-2 text-fg-2 [&_svg]:size-4">
                  <FileText />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-semibold text-fg">{t('details')}</span>
                  <span className="truncate text-xs text-fg-3">{page.title || t('untitled')}</span>
                </span>
              </button>
              <SortableList ids={page.sections.map((s) => s.id)} onMove={(a, b) => setPage({ ...page, sections: move(page.sections, a, b) })} label={(id) => label(page.sections.find((s) => s.id === id)!)}>
                <ol className="flex flex-col gap-1">
                  {page.sections.map((s) => {
                    const Icon = kindIcon[s.kind];
                    return (
                      <SortableRow key={s.id} id={s.id} label={t('move', { section: label(s) })}>
                        {(handle) => (
                          <div
                            className={cn(
                              'flex items-center gap-1 rounded-md bg-surface transition-colors duration-(--motion-fast) hover:bg-surface-2',
                              open === s.id && 'bg-surface-2 ring-1 ring-line',
                            )}
                          >
                            {handle}
                            <button
                              type="button"
                              aria-pressed={open === s.id}
                              onClick={() => setOpen(s.id)}
                              className="flex min-w-0 flex-1 items-center gap-3 rounded-md py-2 pe-2.5 text-start outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-md bg-surface-2 text-fg-2 [&_svg]:size-4">
                                <Icon />
                              </span>
                              <span className="flex min-w-0 flex-col">
                                <span className="truncate text-sm font-semibold text-fg">{label(s)}</span>
                                <span className="truncate text-xs text-fg-3">{s.heading || s.text || t('empty')}</span>
                              </span>
                            </button>
                          </div>
                        )}
                      </SortableRow>
                    );
                  })}
                </ol>
              </SortableList>
            </div>
            <div className="border-t border-line p-3">
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="secondary" block />}>
                  <Plus aria-hidden />
                  {t('add')}
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  {kinds.map((kind) => {
                    const Icon = kindIcon[kind];
                    return (
                      <DropdownMenuItem key={kind} onClick={() => add(kind)}>
                        <Icon aria-hidden />
                        {t('kind.' + kind)}
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </Panel>

          {section ? (
            <Panel
              key={section.id}
              icon={(() => {
                const Icon = kindIcon[section.kind];
                return <Icon />;
              })()}
              title={label(section)}
              info={t('kindInfo.' + section.kind)}
              action={
                // Removing is the section's one action: a red item in its ⋯ menu, as rows elsewhere do.
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={t('sectionActions', { section: label(section) })} />}>
                    <MoreHorizontal aria-hidden />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuItem variant="danger" onClick={() => remove(section.id)}>
                      <Trash2 aria-hidden />
                      {t('remove')}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              }
            >
              <Field>
                <FieldLabel>{t(section.kind === 'quote' ? 'quoteBy' : section.kind === 'faq' ? 'question' : 'heading')}</FieldLabel>
                <Input value={section.heading} onChange={(e) => patch(section.id, { heading: e.target.value })} />
              </Field>
              <Field>
                <FieldLabel>{t(section.kind === 'faq' ? 'answer' : 'text')}</FieldLabel>
                <Textarea rows={5} maxLength={16000} lang={locale} dir={dir} value={section.text} onChange={(e) => patch(section.id, { text: e.target.value })} />
              </Field>
              {section.kind === 'image' || section.kind === 'cta' || section.kind === 'hero' ? (
                <FieldGrid>
                  <Field>
                    <FieldLabel>{t(section.kind === 'image' ? 'alt' : 'label')}</FieldLabel>
                    <Input value={section.label} onChange={(e) => patch(section.id, { label: e.target.value })} />
                  </Field>
                  <Field>
                    <FieldLabel>{t(section.kind === 'image' ? 'imageUrl' : 'url')}</FieldLabel>
                    <Input value={section.url} dir="ltr" className="text-start rtl:text-end" placeholder="/courses" onChange={(e) => patch(section.id, { url: e.target.value })} />
                  </Field>
                </FieldGrid>
              ) : null}
            </Panel>
          ) : (
            <Panel icon={<FileText />} title={t('details')} info={t('detailsInfo')}>
              <Field>
                <span className="flex items-center gap-1">
                  <FieldLabel>{t('slug')}</FieldLabel>
                  <InfoTip about={t('slug')}>{t('slugInfo')}</InfoTip>
                </span>
                <Input dir="ltr" className="text-start rtl:text-end" value={slug} placeholder="summer-workshop" disabled={!!initialSlug || !!revision} onChange={(e) => setSlug(e.target.value)} />
              </Field>
              <Field>
                <FieldLabel>{t('name')}</FieldLabel>
                <Input value={page.title} onChange={(e) => setPage({ ...page, title: e.target.value })} />
              </Field>
              <Field>
                <FieldLabel>{t('meta')}</FieldLabel>
                <Input value={page.searchTitle} onChange={(e) => setPage({ ...page, searchTitle: e.target.value })} />
              </Field>
              <Field>
                <FieldLabel>{t('summary')}</FieldLabel>
                <Input value={page.description} onChange={(e) => setPage({ ...page, description: e.target.value })} />
              </Field>
              <div className="flex flex-col gap-1 rounded-md bg-surface-2 px-4 py-3">
                <span className="truncate text-xs text-fg-3">
                  <Ltr>{address}</Ltr>
                </span>
                <span className="truncate text-base font-medium text-brand-text">{page.searchTitle || page.title || t('untitled')}</span>
                <span className="line-clamp-2 text-sm text-fg-2">{page.description || t('summaryEmpty')}</span>
              </div>
            </Panel>
          )}
        </fieldset>
        {/* Narrower screens: a small card that opens the whole preview, not a shrunken page nobody can read. */}
        {page.sections.length || page.title ? (
          <button
            type="button"
            onClick={() => setPreview(true)}
            className="flex min-w-0 items-center gap-3 rounded-lg bg-surface p-4 text-start shadow-card outline-none transition-colors duration-(--motion-fast) hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring xl:hidden"
          >
            <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-md bg-brand-soft text-on-brand-soft [&_svg]:size-5">
              <Eye />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-base font-semibold text-fg">{t('livePreview')}</span>
              <span className="text-sm break-all text-fg-3">
                <Ltr>{address}</Ltr>
              </span>
            </span>
            <ChevronRight aria-hidden className="icon-dir size-5 shrink-0 text-fg-3" />
          </button>
        ) : null}
        <div className="hidden min-w-0 xl:sticky xl:top-6 xl:block">
          <LivePreview address={address} brandColor={brandColor}>
            {page.sections.length || page.title ? (
              surface
            ) : (
              <EmptyState art={art.sprout} title={t('previewEmpty')} description={t('previewEmptyText')} className="py-24" />
            )}
          </LivePreview>
        </div>
      </div>

      <Dialog open={preview} onOpenChange={setPreview}>
        <DialogContent className="gap-3 sm:max-w-6xl">
          <DialogHeader>
            <DialogTitle>{t('previewOf', { title: page.title || t('untitled') })}</DialogTitle>
          </DialogHeader>
          <BrandStyle color={brandColor} scope={'#' + dialogScope} />
          <div id={dialogScope} className="-mx-5 -mb-5 min-h-0 overflow-y-auto border-t border-line bg-canvas">
            {surface}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
