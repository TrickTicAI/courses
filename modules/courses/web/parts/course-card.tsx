import { ArrowRight, CircleCheck } from 'lucide-react';
import { Badge, Card, Cover, Progress, UiLink, cn } from '@platform/ui';
import type { CourseCardItem } from '../lib/catalogue-items';

const cover = (coverId: string | null) => (coverId ? `/api/courses/media/${coverId}` : undefined);

/** A compact feature for a single result, or a tile in a course grid. */
export function CourseCard({
  href: page, title, description, coverId, meta, price: listed, rating, open: view, priority, lazy, featured = false, headingLevel = 3, owned,
}: Omit<CourseCardItem, 'id' | 'slug'> & {
  href: string;
  open: string;
  priority?: boolean;
  lazy?: boolean;
  featured?: boolean;
  headingLevel?: 2 | 3;
  /** The signed-in learner already has it: an "owned" mark where the price was, and the card continues their learning. */
  owned?: { label: string; href: string; action: string };
}) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const mark = owned ? (
    <Badge tone="success" data-slot="owned">
      <CircleCheck aria-hidden />
      {owned.label}
    </Badge>
  ) : null;
  const price = owned ? undefined : listed;
  const href = owned?.href ?? page;
  const open = owned?.action ?? view;
  return (
    <Card interactive className={cn(
      'group relative h-full w-full overflow-hidden motion-safe:hover:-translate-y-0.5',
      'max-sm:grid max-sm:grid-cols-[4.5rem_minmax(0,1fr)] max-sm:gap-x-4 max-sm:gap-y-3 max-sm:p-4',
      featured && 'sm:flex-row',
    )}>
      <Cover
        src={cover(coverId)}
        {...{ title, description }}
        priority={priority}
        lazy={lazy}
        // A thumbnail on a phone; a third of the page (a third of a featured card) above it.
        sizes={featured ? '(min-width: 640px) 320px, 72px' : '(min-width: 1024px) 420px, (min-width: 640px) 50vw, 72px'}
        className={cn(
          'max-sm:aspect-square max-sm:size-18 max-sm:rounded-md',
          'motion-safe:[&_img]:transition-transform motion-safe:group-hover:[&_img]:scale-105',
          featured && 'sm:my-3 sm:ms-3 sm:w-1/3 sm:max-w-80 sm:shrink-0 sm:self-center sm:rounded-md',
          featured && !coverId && 'sm:aspect-[2/1]',
        )}
      />
      <div className={cn('contents sm:flex sm:min-w-0 sm:flex-1 sm:flex-col sm:gap-2 sm:p-4', featured && 'sm:justify-center sm:px-6 sm:py-5')}>
        <div className="flex min-w-0 flex-col items-start justify-center gap-1">
          <Heading className={cn('text-card-title font-semibold leading-snug text-fg', featured && 'sm:text-lg')}>
            <UiLink href={href} dir="auto" className="line-clamp-2 wrap-anywhere outline-none after:absolute after:inset-0 group-hover:underline group-focus-within:underline">
              {title}
            </UiLink>
          </Heading>
          {/* The price is a fact of its own under the title, not a footnote beside it. */}
          {price ? <bdi className={cn('num text-base font-semibold text-fg sm:text-md', featured && '@2xl:hidden')}>{price}</bdi> : null}
          {mark ? <span className={cn(featured && '@2xl:hidden')}>{mark}</span> : null}
        </div>
        <div className="col-span-full flex flex-col items-start gap-1">
          {/* The description takes its own direction, so a cut-off one in the other language ends with its "…" after its last word. */}
          {description ? <p dir="auto" className={cn('line-clamp-2 text-sm text-fg-2', featured && 'max-w-prose')}>{description}</p> : null}
          {rating ? <p className="text-xs text-fg-2">{rating}</p> : null}
          {meta ? <p className="text-xs text-fg-3">{meta}</p> : null}
        </div>
        <span aria-hidden className={cn(
          'col-span-full inline-flex items-center gap-1 text-sm font-medium text-brand-text',
          !featured && 'sm:mt-auto',
          featured && '@2xl:hidden',
        )}>
          {open}
          <ArrowRight aria-hidden className="icon-dir size-4" />
        </span>
      </div>
      {featured ? (
        // On a wide card (not in a page section's narrow column) the one course's price and way in stand at the card's end, so the row reads as one offer.
        <div className="my-5 hidden shrink-0 flex-col items-end justify-center gap-3 border-s border-line px-8 @2xl:flex">
          {price ? <bdi className="num text-xl font-semibold text-fg">{price}</bdi> : null}
          {mark}
          <span aria-hidden className="inline-flex items-center gap-1 text-sm font-semibold text-brand-text">
            {open}
            <ArrowRight aria-hidden className="icon-dir size-4" />
          </span>
        </div>
      ) : null}
    </Card>
  );
}

/**
 * One of the learner's courses: cover, name, where they are ("Next: …") and
 * the progress with its count at the start and the percentage at the end of
 * the same line. A column of cards on a computer, a row with a thumbnail on a
 * phone so the whole library fits on about one screen.
 */
export function LibraryCard({
  href,
  title,
  coverId,
  next,
  percent,
  count,
  tone = 'brand',
  featured,
  action,
  className,
}: {
  href: string;
  title: string;
  coverId: string | null;
  /** The only course in view: one wide row (cover at the start) instead of a lone small card. */
  featured?: boolean;
  /** What opening it does ("Continue", "Review"): a button on the featured row, a short link on a phone. */
  action?: string;
  next: React.ReactNode;
  percent: number;
  count: string;
  /** The bar's meaning: finished (success) or waiting on a quiz (warning). */
  tone?: 'brand' | 'success' | 'warning';
  className?: string;
}) {
  return (
    <Card interactive className={cn('relative h-full w-full overflow-hidden max-sm:flex-row max-sm:items-center', featured && 'sm:flex-row', className)}>
      <Cover
        src={cover(coverId)}
        title={title}
        sizes={featured ? '(min-width: 640px) min(40vw, 448px), 112px' : '(min-width: 1024px) 420px, (min-width: 640px) 50vw, 112px'}
        className={cn('max-sm:ms-3 max-sm:w-28 max-sm:shrink-0 max-sm:rounded-md', featured && 'sm:w-2/5 sm:max-w-md sm:shrink-0')}
      />
      <div className={cn('flex min-w-0 flex-1 flex-col gap-1 p-3 sm:gap-1.5 sm:p-4', featured && 'sm:justify-center sm:gap-2 sm:p-7')}>
        <h3 className={cn('line-clamp-2 font-semibold text-fg', featured ? 'text-base sm:text-lg' : 'text-base')}>
          <UiLink href={href} className="rounded-xs outline-none after:absolute after:inset-0">
            <bdi>{title}</bdi>
          </UiLink>
        </h3>
        <div className="flex min-w-0 items-start gap-1.5 text-sm text-fg-3 [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0">{next}</div>
        <div className={cn('mt-auto flex flex-col gap-1.5 pt-2', featured && 'sm:mt-2')}>
          <Progress value={percent} aria-label={count} size="sm" tone={tone} />
          <p className="flex items-baseline justify-between gap-3 text-xs text-fg-3">
            <span className="truncate">{count}</span>
            <span className={cn('num shrink-0 font-medium', tone === 'success' ? 'text-success' : tone === 'warning' ? 'text-warning' : 'text-fg-2')}>{percent}%</span>
          </p>
        </div>
        {featured && action ? (
          // The whole card is the link; this only shows what it does.
          <span aria-hidden className="mt-1 inline-flex w-fit items-center gap-1 text-sm font-medium text-brand-text sm:mt-3 sm:h-10 sm:gap-2 sm:rounded-md sm:bg-primary sm:px-4 sm:font-semibold sm:text-primary-foreground sm:shadow-control [&_svg]:size-4">
            {action}
            <ArrowRight className="icon-dir" />
          </span>
        ) : null}
      </div>
    </Card>
  );
}
