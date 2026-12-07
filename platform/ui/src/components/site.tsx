import * as React from 'react';
import { cn } from '../lib/utils';

/*
 * The public site's pieces, as course storefronts (Teachable, Thinkific, Podia, Maven) build
 * their pages: a soft band in the school's colour that names the page, the content on the plain
 * canvas under it, and one closing band that asks for the next step.
 */

/**
 * A public page's title band spans the canvas with the page's
 * title, one line about it and its actions; `aside` (a picture, a featured course, a search)
 * stands at the end on a computer and under the text on a phone.
 */
export function PageBand({
  title,
  description,
  eyebrow,
  crumb,
  actions,
  aside,
  below,
  size = 'page',
  align = 'start',
  headingLevel = 1,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** A short line above the title (a badge, "Valid certificate"). */
  eyebrow?: React.ReactNode;
  /** A link back up ("‹ Catalogue"). */
  crumb?: React.ReactNode;
  actions?: React.ReactNode;
  aside?: React.ReactNode;
  /** Under the text at full width (a search field, tabs). */
  below?: React.ReactNode;
  size?: 'page' | 'prose';
  align?: 'start' | 'center';
  headingLevel?: 1 | 2;
  className?: string;
}) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  return (
    <div data-slot="page-band" className={cn('border-b border-line bg-surface', className)}>
      <div
        className={cn(
          'mx-auto grid w-full gap-5 px-4 py-6 sm:px-10 sm:py-9',
          size === 'page' ? 'max-w-page' : 'max-w-prose',
          aside && 'lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:items-center lg:gap-8',
        )}
      >
        <div className={cn('flex min-w-0 flex-col gap-2', align === 'center' && 'items-center text-center')}>
          {crumb}
          {eyebrow}
          <Heading className="text-xl font-semibold tracking-tight text-balance text-fg sm:text-2xl">{title}</Heading>
          {description ? <p className="max-w-2xl text-base leading-relaxed text-fg-2">{description}</p> : null}
          {actions ? <div className="mt-2 flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">{actions}</div> : null}
          {below ? <div className="mt-2 w-full">{below}</div> : null}
        </div>
        {aside ? <div className="min-w-0">{aside}</div> : null}
      </div>
    </div>
  );
}

/** The closing band of a public page: the brand colour, its 3D picture, a title, one line and one button. */
export function CtaBand({
  art,
  title,
  description,
  action,
  className,
}: {
  art?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** One <LinkButton variant="inverse" size="lg">. */
  action: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      data-slot="cta-band"
      className={cn(
        'flex flex-col items-center gap-3 rounded-lg bg-brand-wash p-5 text-center text-fg shadow-card sm:flex-row sm:gap-5 sm:p-6 sm:text-start',
        className,
      )}
    >
      {art ? <img src={art} alt="" aria-hidden className="size-12 shrink-0 object-contain sm:size-16" /> : null}
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <h2 className="text-lg font-semibold tracking-tight sm:text-xl">{title}</h2>
        {description ? <p className="text-base text-fg-2">{description}</p> : null}
      </div>
      <div className="shrink-0">{action}</div>
    </section>
  );
}

/** What a school gives its learners, as a row of 3D pictures with a title and one line each. */
export function FeatureList({
  items,
  className,
}: {
  items: { art: string; title: React.ReactNode; text?: React.ReactNode }[];
  className?: string;
}) {
  return (
    <ul data-slot="feature-list" className={cn('grid gap-3 sm:grid-cols-2 lg:grid-cols-4', className)}>
      {items.map((item, i) => (
        <li key={i} className="flex items-center gap-3 rounded-lg bg-surface p-4 shadow-card">
          <img src={item.art} alt="" aria-hidden className="size-11 shrink-0 object-contain" />
          <div className="flex min-w-0 flex-col gap-1">
            <h3 className="text-card-title font-semibold text-fg">{item.title}</h3>
            {item.text ? <p className="text-sm text-fg-2">{item.text}</p> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** A compact auth form inside the school frame, with a brand panel on wide screens. */
export function AuthCard({
  title,
  description,
  art,
  schoolName,
  tagline,
  highlights,
  variant = 'form',
  footer,
  children,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  art?: string;
  schoolName?: string;
  /** One line about the school under its name on the brand panel. */
  tagline?: React.ReactNode;
  /** What the school offers, as a short row of facts on the brand panel, with the row's name. */
  highlights?: { label: string; items: { icon: React.ReactNode; text: React.ReactNode }[] };
  variant?: 'form' | 'notice';
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const notice = variant === 'notice';
  return (
    <div
      data-slot="auth"
      className={cn('flex flex-1 bg-surface', className)}
    >
      <div className="mx-auto flex w-full max-w-screen-2xl">
        <div className="flex min-w-0 flex-1 items-start justify-center px-4 py-8 sm:items-center sm:px-10 sm:py-12">
          <div className={cn('flex w-full max-w-96 flex-col gap-6', notice && 'gap-4 max-lg:rounded-lg max-lg:bg-brand-soft max-lg:p-5 lg:gap-6')}>
            <header className={cn('flex items-center gap-4', !notice && 'rounded-lg bg-brand-soft p-4 lg:bg-transparent lg:p-0')}>
              <div className="min-w-0 flex-1">
                <h1 className="text-xl font-semibold tracking-tight text-balance text-fg lg:text-2xl">{title}</h1>
                {!notice && description ? <p className="mt-1.5 text-base leading-relaxed text-fg-2">{description}</p> : null}
              </div>
              {art ? (
                <img src={art} alt="" className="size-16 shrink-0 object-contain lg:hidden" />
              ) : null}
            </header>
            {notice && description ? <p className="text-base leading-relaxed text-pretty text-fg-2 lg:-mt-2">{description}</p> : null}
            {children ? (
              <div className="flex flex-col gap-4 [&_[data-slot=input]]:h-10 [&_.w-full[data-slot=button]]:h-10 [&_.w-full[data-slot=link-button]]:h-10">
                {children}
              </div>
            ) : null}
            {/* A notice's text starts at the reading edge, so its footer link does too. */}
            {footer ? <p className={cn('text-sm text-fg-2', notice ? 'text-start' : 'text-center')}>{footer}</p> : null}
          </div>
        </div>
        {art ? (
          <div className="relative isolate m-3 ms-0 hidden w-[40%] items-center justify-center overflow-hidden rounded-lg bg-brand-soft lg:flex">
            <div className="relative flex w-full max-w-md min-w-0 flex-col items-center gap-5 px-10 py-14 text-center">
              <div className="relative isolate grid size-48 place-items-center rounded-full border border-brand/20">
                <span aria-hidden className="absolute inset-4 -z-10 rounded-full bg-brand/10" />
                <img src={art} alt="" className="size-36 object-contain" />
              </div>
              {schoolName || tagline ? (
                <div className="flex flex-col gap-2">
                  {schoolName ? <p className="text-2xl font-semibold tracking-tight text-balance wrap-anywhere text-on-brand-soft">{schoolName}</p> : null}
                  {tagline ? <p className="text-base leading-relaxed text-pretty text-fg-2">{tagline}</p> : null}
                </div>
              ) : null}
              {highlights?.items.length ? (
                <ul aria-label={highlights.label} className="flex flex-wrap justify-center gap-2">
                  {highlights.items.map((item, i) => (
                    <li
                      key={i}
                      className="flex items-center gap-2 rounded-full bg-surface px-3.5 py-1.5 text-sm font-medium text-fg shadow-card [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-brand-text"
                    >
                      {item.icon}
                      {item.text}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** The school's clay artwork, grouped into one compact illustration beside the title. */
export function HeroArt({ pictures, className }: { pictures: string[]; className?: string }) {
  const [main, ...rest] = pictures;
  const spots = ['start-[6%] top-[14%] size-[26%]', 'end-[6%] top-[9%] size-[23%]', 'end-[13%] bottom-[7%] size-[23%]'];
  return (
    <div aria-hidden data-slot="hero-art" className={cn('relative mx-auto aspect-[2/1] w-full max-w-md rounded-lg bg-brand-wash', className)}>
      {main ? <img src={main} alt="" className="absolute inset-0 m-auto h-4/5 w-1/2 object-contain" /> : null}
      {rest.slice(0, 3).map((src, i) => (
        <img key={src} src={src} alt="" className={cn('absolute object-contain', spots[i])} />
      ))}
    </div>
  );
}
