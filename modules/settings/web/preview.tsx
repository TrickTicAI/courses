'use client';

import { createContext, useContext, useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ExternalLink, Eye } from 'lucide-react';
import { BrandStyle, Cover, LinkButton, Ltr, cn } from '@platform/ui';

/** The school as the previews draw it: its name, pictures, colour and web address. */
export interface PreviewSchool {
  name: string;
  logo: string | null;
  favicon: string | null;
  brandColor: string;
  /** The site's host, shown in the preview's address bar. */
  host: string;
  /** The school's first published courses (their own titles and covers); none in a new school. */
  courses?: PreviewCourse[];
}

/** A course as the previews draw it: its title and its own cover, or none for a generated one. */
export interface PreviewCourse {
  title: string;
  description: string;
  cover: string | null;
  /** One of the stand-in courses of a school with none published yet. */
  sample?: boolean;
}

const SchoolContext = createContext<PreviewSchool>({ name: '', logo: null, favicon: null, brandColor: '#0f7b6c', host: '' }); // design-tokens-ignore: the default brand colour as data

/**
 * The setup wizard's previews stand beside a short step: a slimmer stage and a one-line browser bar
 * (the address only, no tab) so the preview ends about where the step's fields do.
 */
const CompactContext = createContext(false);
export function CompactPreviews({ children }: { children: React.ReactNode }) {
  return <CompactContext.Provider value>{children}</CompactContext.Provider>;
}
export const useCompactPreview = () => useContext(CompactContext);

/** Gives the settings previews the school they draw (the page reads it on the server). */
export function SchoolPreview({ school, children }: { school: PreviewSchool; children: React.ReactNode }) {
  return <SchoolContext.Provider value={school}>{children}</SchoolContext.Provider>;
}

export const usePreviewSchool = () => useContext(SchoolContext);

/**
 * The courses a preview shows: the school's own when it has published some, otherwise two sample
 * courses (named in the owner's language, with generated covers), so a preview is never grey bars.
 */
export function usePreviewCourses(count = 2): PreviewCourse[] {
  const t = useTranslations('settings.page.sample');
  const own = usePreviewSchool().courses ?? [];
  const samples = [
    { title: t('first'), description: t('firstText'), cover: null, sample: true },
    { title: t('second'), description: t('secondText'), cover: null, sample: true },
  ];
  return (own.length ? own : samples).slice(0, count);
}

/** A course's picture in a preview: its own cover, or the generated one every course without a cover gets. */
export function PreviewCover({ course, className }: { course: PreviewCourse; className?: string }) {
  if (course.sample) return <SampleCover seed={course.title} className={cn('aspect-video rounded-sm', className)} />;
  return <Cover src={course.cover ?? undefined} title={course.title} description={course.description} className={cn('aspect-video max-h-none rounded-sm', className)} />;
}

/**
 * A sample course's cover: a soft-focus, photo-like wash of light in the school's colour. A sample
 * stands for no subject, so it never borrows a 3D picture (each of those means one thing).
 */
function SampleCover({ seed, className }: { seed: string; className?: string }) {
  const mirrored = [...seed].reduce((sum, c) => sum + c.codePointAt(0)!, 0) % 2 === 1;
  return (
    <span aria-hidden className={cn('relative isolate block overflow-hidden bg-brand-soft', className)}>
      <span className={cn('absolute -top-1/4 aspect-square w-3/4 rounded-full bg-brand opacity-70 blur-md', mirrored ? '-start-1/6' : '-end-1/6')} />
      <span className={cn('absolute -bottom-1/2 aspect-square w-2/3 rounded-full bg-chart-2 opacity-50 blur-md', mirrored ? '-end-1/12' : '-start-1/12')} />
      <span className={cn('absolute top-1/6 aspect-square w-1/3 rounded-full bg-on-brand opacity-60 blur-md', mirrored ? 'end-1/5' : 'start-1/5')} />
      <span className={cn('absolute bottom-1/6 aspect-square w-1/6 rounded-full bg-chart-3 opacity-50 blur-sm', mirrored ? 'start-1/3' : 'end-1/3')} />
    </span>
  );
}

/** The school's logo, or the first letter of its name on its colour when there is none (or it fails to load). */
export function SchoolMark({ src, name, className }: { src: string | null; name: string; className: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (src && broken !== src)
    return <img src={src} alt="" className={cn(className, 'shrink-0 rounded-xs object-contain')} onError={() => setBroken(src)} />;
  return (
    <span className={cn(className, 'grid shrink-0 place-items-center rounded-xs bg-brand text-xs font-semibold text-on-brand')}>
      {name.trim().charAt(0) || '·'}
    </span>
  );
}

/**
 * A settings part beside what it changes: the form on one half and its live preview on the other
 * on a wide screen, both as tall as the taller one; stacked on a smaller one.
 */
export function SettingsColumns({ preview, children }: { preview: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid items-stretch gap-5 xl:grid-cols-2">
      {/* The last card grows so its save bar lines up with the preview's foot. */}
      <div className="flex min-w-0 flex-col gap-5 *:last:flex-1">{children}</div>
      {preview}
    </div>
  );
}

/**
 * The live preview: a quiet stage holding the page as visitors will see it, labelled on its own
 * first line. On a phone the picture of a page would be a phone inside a phone, so the stage gives
 * way to one line that opens the real page.
 */
export function PreviewPane({
  label,
  href,
  phone,
  className,
  children,
}: {
  label: string;
  /** Keep the stage on a phone too (a message, not a page). */
  phone?: boolean;
  /** The real page this previews, opened from the phone's link and the stage's corner. */
  href?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const t = useTranslations('settings.page');
  const id = useId();
  const compact = useContext(CompactContext);
  return (
    <>
      <section
        aria-labelledby={id}
        className={cn('flex min-w-0 flex-col rounded-lg bg-surface-2 p-4 ring-1 ring-line', compact ? 'gap-3' : 'gap-4 sm:p-5', !phone && 'max-sm:hidden', className)}
      >
        <div className={cn('flex items-center gap-2', compact ? 'min-h-6' : 'min-h-8')}>
          <Eye aria-hidden className="size-4 shrink-0 text-fg-2" />
          <h2 id={id} className="min-w-0 flex-1 text-sm font-semibold text-fg-2">
            {label}
          </h2>
          {href ? (
            <LinkButton variant="plain" size="sm" href={href} target="_blank" rel="noreferrer">
              {t('open')}
              <ExternalLink aria-hidden />
            </LinkButton>
          ) : null}
        </div>
        <div className="flex flex-1 flex-col justify-center gap-4">{children}</div>
      </section>
      {href ? (
        <LinkButton variant="secondary" href={href} target="_blank" rel="noreferrer" className="justify-self-center sm:hidden">
          <Eye aria-hidden />
          {t('seeLive')}
          <ExternalLink aria-hidden />
        </LinkButton>
      ) : null}
    </>
  );
}

/** A browser window around a preview: the tab with the school's icon and name, and the address. */
export function BrowserWindow({
  school,
  path = '',
  className,
  children,
}: {
  /** Defaults to the saved school; the look form passes what is being typed. */
  school?: Partial<PreviewSchool>;
  path?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const saved = usePreviewSchool();
  const { name, favicon, brandColor, host } = { ...saved, ...school };
  // The preview takes the school's colour, also where the owner pages use a neutral one.
  const scope = 'preview-' + useId().replace(/[^\w-]/g, '');
  const compact = useContext(CompactContext);
  const dots = (
    <span className={cn('flex shrink-0 gap-1.5 self-center', !compact && 'pb-2')}>
      <span className="size-2.5 rounded-full bg-line-strong" />
      <span className="size-2.5 rounded-full bg-line-strong" />
      <span className="size-2.5 rounded-full bg-line-strong" />
    </span>
  );
  if (compact)
    return (
      <div
        id={scope}
        aria-hidden
        className={cn('pointer-events-none w-full overflow-hidden rounded-lg bg-canvas shadow-card ring-1 ring-line select-none', className)}
      >
        <BrandStyle color={brandColor} scope={'#' + scope} />
        <div className="flex items-center gap-3 border-b border-line bg-surface-3 px-3 py-1.5">
          {dots}
          <span className="flex min-w-0 flex-1 items-center gap-2 rounded-full bg-surface px-2.5 py-1 text-xs text-fg-3">
            <SchoolMark src={favicon} name={name} className="size-4" />
            <Ltr className="block min-w-0 truncate text-start">{host + path}</Ltr>
          </span>
        </div>
        {children}
      </div>
    );
  return (
    <div
      id={scope}
      aria-hidden
      className={cn('pointer-events-none w-full overflow-hidden rounded-lg bg-canvas shadow-card ring-1 ring-line select-none', className)}
    >
      <BrandStyle color={brandColor} scope={'#' + scope} />
      <div className="flex items-end gap-3 bg-surface-3 px-3 pt-2">
        {dots}
        <span className="flex min-w-0 max-w-52 items-center gap-2 rounded-t-md bg-surface px-3 py-1.5 text-xs text-fg-2">
          <SchoolMark src={favicon} name={name} className="size-4" />
          <span dir="auto" className="truncate">
            {name}
          </span>
        </span>
      </div>
      <div className="border-b border-line bg-surface px-3 py-1.5">
        <Ltr className="block truncate rounded-full bg-surface-2 px-3 py-1 text-start text-xs text-fg-3">{host + path}</Ltr>
      </div>
      {children}
    </div>
  );
}
