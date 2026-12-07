import * as React from 'react';
import { ArrowRight, Quote } from 'lucide-react';
import {
  Accordion,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
  Container,
  HeroArt,
  LinkButton,
  art,
  cn,
} from '@platform/ui';
import { SiteImage } from './site-image';
import type { PageDocument } from '../model';
import { isSafePageLink } from '../sections';

type Block = PageDocument['sections'][number];

/** Consecutive questions become one list, the way FAQ sections read. */
function group(sections: Block[]) {
  const out: (Block | Block[])[] = [];
  for (const s of sections) {
    const last = out.at(-1);
    if (s.kind === 'faq' && Array.isArray(last)) last.push(s);
    else out.push(s.kind === 'faq' ? [s] : s);
  }
  return out;
}

const sectionTitle = 'text-xl font-semibold leading-tight tracking-tight text-balance text-fg sm:text-2xl';
const readingColumn = 'mx-auto w-full max-w-prose';
const bodyCopy = 'text-md leading-relaxed whitespace-pre-line text-fg-2';

function hasAction(block: Block) {
  return (block.kind === 'hero' || block.kind === 'cta') && block.label && isSafePageLink(block.url);
}

/** Shared with the editor preview. The public route supplies fully populated course cards. */
export function PageSurface({
  page,
  locale,
  courseCount,
  coursesSlot,
  browseLabel,
  preview = false,
  home = false,
}: {
  page: PageDocument;
  locale: string;
  courseCount: number;
  coursesSlot?: React.ReactNode;
  browseLabel: string;
  preview?: boolean;
  home?: boolean;
}) {
  const [first, ...rest] = page.sections;
  const opening = first?.kind === 'hero' ? first : undefined;
  // An image placed directly after the introduction illustrates that introduction.
  const next = rest[0];
  const illustration = opening && next?.kind === 'image' && !next.heading && isSafePageLink(next.url) ? next : undefined;
  const body = illustration ? rest.slice(1) : opening ? rest : page.sections;
  const Heading = preview ? 'h2' : 'h1';
  const primary = page.sections.find(hasAction);
  const action = (s: Block) => hasAction(s) ? (
    <LinkButton href={s.url} variant={s === primary ? 'primary' : 'secondary'} size="lg" className="max-w-full">
      <span className="min-w-0 whitespace-normal">{s.label}</span>
      <ArrowRight aria-hidden className="icon-dir size-4" />
    </LinkButton>
  ) : null;

  return (
    <article className="min-w-0 text-fg wrap-anywhere">
      <header className={cn('border-b border-line', illustration ? 'bg-brand-wash' : (opening || !first) && 'bg-surface')}>
        <Container className={cn(
          'grid gap-5',
          opening || !first ? 'py-7 sm:py-10' : 'py-6 sm:py-10',
          illustration ? 'md:grid-cols-2 md:items-center md:gap-12' :
            opening && !home && 'sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] sm:items-center sm:gap-10',
        )}>
          <div className={cn('flex min-w-0 flex-col items-start gap-3 sm:gap-4', home && opening && !illustration && 'items-center text-center')}>
            {home && opening && !illustration && <img src={art.book} alt="" className="size-7 object-contain" />}
            {opening?.heading && <p className="text-sm font-medium text-brand-text">{opening.heading}</p>}
            {!first && <img src={art.book} alt="" className="size-14 rounded-lg bg-brand-wash p-2" />}
            <Heading className={cn(
              'max-w-4xl font-semibold leading-tight tracking-tight text-balance',
              opening && !home ? 'text-3xl font-bold lg:text-display' : opening ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl',
            )}>{page.title}</Heading>
            {opening?.text && <p className={cn('max-w-prose', bodyCopy)}>{opening.text}</p>}
            {opening && action(opening)}
            {!first && (
              <>
                {page.description && <p className={cn('max-w-prose', bodyCopy)}>{page.description}</p>}
                <LinkButton href={'/' + locale + '/courses'} variant="primary" art={art.book}>
                  {browseLabel}<ArrowRight aria-hidden className="icon-dir size-4" />
                </LinkButton>
              </>
            )}
          </div>
          {illustration ? (
            <figure className="grid min-w-0 gap-2">
              <SiteImage key={illustration.url} src={illustration.url} alt={illustration.label} featured />
              {illustration.text && <figcaption className="text-sm whitespace-pre-line text-fg-2">{illustration.text}</figcaption>}
            </figure>
          ) : opening && !home && <HeroArt pictures={[art.book, art.sprout]} className="max-w-xs sm:max-w-md" />}
        </Container>
      </header>
      {body.length > 0 && (
        <Container className="flex flex-col gap-8 py-8 sm:gap-14 sm:py-14">
          {group(body).map((s) => {
            if (Array.isArray(s))
              return (
                <Accordion key={s[0]!.id} className={cn(readingColumn, 'gap-3')}>
                  {s.map((q) => (
                    <AccordionItem key={q.id} value={q.id} className="rounded-lg border border-line bg-surface px-5 last:border-b">
                      <AccordionTrigger>{q.heading}</AccordionTrigger>
                      <AccordionPanel>
                        <p className="whitespace-pre-line">{q.text}</p>
                      </AccordionPanel>
                    </AccordionItem>
                  ))}
                </Accordion>
              );
            switch (s.kind) {
              case 'hero':
              case 'cta':
                return (
                  <section key={s.id} className={cn(
                    'flex flex-col items-center gap-4 rounded-lg bg-brand-wash px-5 py-7 text-center sm:px-10 sm:py-10',
                    !home && s.kind === 'cta' && 'sm:flex-row sm:gap-6 sm:text-start',
                  )}>
                    {s.kind === 'cta' && <img src={art.launch} alt="" className="size-12 shrink-0 object-contain" />}
                    <div className="grid min-w-0 flex-1 gap-2">
                      {s.heading && <h2 className={sectionTitle}>{s.heading}</h2>}
                      {s.text && <p className={cn('max-w-prose', bodyCopy)}>{s.text}</p>}
                    </div>
                    {action(s)}
                  </section>
                );
              case 'courses':
                return (
                  <section key={s.id} className={cn(
                    'grid gap-5 sm:gap-6',
                    courseCount === 1 && (s.heading || s.text) && 'lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:items-center lg:gap-12',
                  )}>
                    {(s.heading || s.text) && (
                      <header className="grid gap-2">
                        {s.heading && <h2 className={sectionTitle}>{s.heading}</h2>}
                        {s.text && <p className={cn('max-w-prose', bodyCopy)}>{s.text}</p>}
                      </header>
                    )}
                    {coursesSlot}
                  </section>
                );
              case 'quote':
                return (
                  <figure key={s.id} className={cn(readingColumn, 'grid gap-3 rounded-lg bg-surface p-5 shadow-card sm:p-8')}>
                    <Quote aria-hidden className="size-6 text-brand-text" />
                    <blockquote className="text-lg leading-relaxed whitespace-pre-line">{s.text}</blockquote>
                    {s.heading && <figcaption className="text-sm font-semibold text-fg-2">{s.heading}</figcaption>}
                  </figure>
                );
              case 'image':
                return (
                  <figure key={s.id} className="mx-auto grid w-full max-w-4xl gap-3">
                    {s.heading && <h2 className={sectionTitle}>{s.heading}</h2>}
                    {isSafePageLink(s.url) && <SiteImage key={s.url} src={s.url} alt={s.label} />}
                    {s.text && <figcaption className="text-center text-sm whitespace-pre-line text-fg-2">{s.text}</figcaption>}
                  </figure>
                );
              case 'text':
                return (
                  <section key={s.id} className={cn(readingColumn, 'grid gap-3')}>
                    {s.heading && <h2 className={sectionTitle}>{s.heading}</h2>}
                    {s.text && <p className={bodyCopy}>{s.text}</p>}
                  </section>
                );
            }
          })}
        </Container>
      )}
    </article>
  );
}
