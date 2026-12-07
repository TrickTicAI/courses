'use client';

import * as React from 'react';
import { cn } from '../lib/utils';
import { useUiStrings } from '../lib/strings';

/* ---------- Card: one object the person can act on as a whole ---------- */

export function Card({ className, interactive, ...props }: React.ComponentProps<'div'> & { interactive?: boolean }) {
  return (
    <div
      data-slot="card"
      className={cn(
        'flex flex-col rounded-lg bg-surface shadow-card text-fg',
        interactive &&
          'transition-[box-shadow,background-color] duration-(--motion-fast) has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring hover:bg-surface-2',
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({
  className,
  icon,
  title,
  action,
  description,
  ...props
}: Omit<React.ComponentProps<'div'>, 'title'> & {
  icon?: React.ReactNode;
  title: React.ReactNode;
  action?: React.ReactNode;
  description?: React.ReactNode;
}) {
  return (
    <div data-slot="card-header" className={cn('flex flex-col gap-1 p-5 pb-0', className)} {...props}>
      <div className="flex items-center gap-2.5">
        {icon ? <span className="flex shrink-0 text-fg-3 [&_svg]:size-[1.125rem]">{icon}</span> : null}
        <h3 className="min-w-0 flex-1 text-card-title font-semibold text-fg">{title}</h3>
        {action}
      </div>
      {description ? <p className="text-sm text-fg-3">{description}</p> : null}
    </div>
  );
}

export function CardBody({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card-body" className={cn('p-5', className)} {...props} />;
}

export function CardFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card-footer" className={cn('mt-auto flex items-center gap-2 border-t border-line px-5 py-3.5', className)} {...props} />;
}

/* ---------- Stat tile ---------- */

/**
 * A figure: its 3D picture, the title with one detail line under it, and the
 * number on the far side, centred across both lines. The whole tile can be a
 * link. Colour the number only when it is urgent.
 */
export function StatTile({
  art,
  label,
  detail,
  value,
  trend,
  tone = 'default',
  className,
  render,
}: {
  art?: string;
  label: React.ReactNode;
  detail?: React.ReactNode;
  value: React.ReactNode;
  trend?: { label: React.ReactNode; direction: 'up' | 'down' | 'flat' };
  tone?: 'default' | 'warning' | 'danger';
  className?: string;
  /** Render the tile as a link: `<a href="…" />` or the app's Link. */
  render?: React.ReactElement;
}) {
  // Under 15rem of its own width (two across on a phone) the tile is compact: the picture and the
  // number on the first line, the title and its line under them. The title and its line wrap rather
  // than end in an ellipsis; the number never wraps.
  const body = (
    <span
      className={cn(
        'flex min-w-0 items-center gap-4 px-4 py-3.5',
        '@max-[15rem]/stat:grid @max-[15rem]/stat:grid-cols-[minmax(0,1fr)_auto] @max-[15rem]/stat:gap-x-2 @max-[15rem]/stat:gap-y-2 @max-[15rem]/stat:p-3.5',
      )}
    >
      {art ? <img src={art} alt="" aria-hidden className="size-12 shrink-0 object-contain @max-[15rem]/stat:col-start-1 @max-[15rem]/stat:row-start-1 @max-[15rem]/stat:size-9" /> : null}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 @max-[15rem]/stat:col-span-2 @max-[15rem]/stat:row-start-2">
        <span className="text-base font-medium break-words text-fg @max-[15rem]/stat:text-sm">{label}</span>
        {detail || trend ? (
          <span className="flex min-w-0 items-center gap-2 text-sm text-fg-3 @max-[15rem]/stat:text-xs">
            {trend ? (
              <span
                className={cn(
                  'num inline-flex shrink-0 items-center rounded-full px-1.5 text-xs font-medium',
                  trend.direction === 'up' && 'bg-success-soft text-success',
                  trend.direction === 'down' && 'bg-danger-soft text-danger',
                  trend.direction === 'flat' && 'bg-surface-2 text-fg-2',
                )}
              >
                <bdi dir="ltr">{trend.label}</bdi>
              </span>
            ) : null}
            {detail ? <span className="min-w-0 break-words">{detail}</span> : null}
          </span>
        ) : null}
      </span>
      <span
        className={cn(
          'num shrink-0 text-metric font-semibold tracking-tight whitespace-nowrap',
          '@max-[15rem]/stat:row-start-1 @max-[15rem]/stat:self-center @max-[15rem]/stat:text-xl',
          art ? '@max-[15rem]/stat:col-start-2' : '@max-[15rem]/stat:col-start-1',
          tone === 'default' && 'text-fg',
          tone === 'warning' && 'text-warning',
          tone === 'danger' && 'text-danger',
        )}
      >
        {value}
      </span>
    </span>
  );
  const classes = cn(
    '@container/stat block min-w-0 rounded-lg bg-surface shadow-card',
    render && 'outline-none transition-colors duration-(--motion-fast) hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring',
    className,
  );
  if (render) return React.cloneElement(render as React.ReactElement<{ className?: string; children?: React.ReactNode }>, { className: classes, children: body });
  return (
    <div data-slot="stat-tile" className={classes}>
      {body}
    </div>
  );
}

/* ---------- Data table with a stacked phone layout ---------- */

export interface Column<Row> {
  key: string;
  header: React.ReactNode;
  cell: (row: Row) => React.ReactNode;
  /** The row's name: bold, first, and the stacked card's title on a phone. */
  primary?: boolean;
  align?: 'start' | 'center' | 'end';
  /** Leave the column out of the stacked phone layout. */
  hideWhenStacked?: boolean;
  /** Leave the column out of the table below a 1280 px window (a small laptop), so the rest fit. */
  lowPriority?: boolean;
  /** Row actions: end of the row; top end of the stacked card. */
  actions?: boolean;
  className?: string;
}

/**
 * A table on a computer; under 40rem of its own width each row becomes a
 * stacked card (name first, then label and value pairs), so nothing scrolls
 * sideways on a phone. Container-query based, so it works in a narrow panel too.
 */
export function DataTable<Row>({
  columns,
  rows,
  rowKey,
  caption,
  empty,
  className,
  selectedKey,
}: {
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  caption: React.ReactNode;
  empty?: React.ReactNode;
  className?: string;
  selectedKey?: string;
}) {
  const t = useUiStrings();
  const alignClass = (a: Column<Row>['align']) => (a === 'end' ? 'text-end' : a === 'center' ? 'text-center' : 'text-start');
  return (
    // A table wider than its card scrolls inside the card, never the whole page (relative, so its
    // screen-reader-only labels scroll with it instead of widening the page).
    <div data-slot="data-table" className={cn('@container relative overflow-x-auto', className)}>
      <table className="w-full border-separate border-spacing-0 text-base @max-[40rem]:block">
        <caption className="sr-only">{caption}</caption>
        <thead className="@max-[40rem]:sr-only">
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={cn('h-10 border-b border-line px-3 text-xs font-medium whitespace-nowrap text-fg-3 first:ps-4 last:pe-4', alignClass(col.align), col.lowPriority && 'max-xl:hidden', col.className)}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="@max-[40rem]:block">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-10 text-center text-fg-3">
                {empty ?? t.noResults}
              </td>
            </tr>
          ) : (
            rows.map((row) => {
              const key = rowKey(row);
              return (
                <tr
                  key={key}
                  aria-selected={selectedKey ? key === selectedKey : undefined}
                  className={cn(
                    'group/row transition-colors duration-(--motion-fast) hover:bg-surface-2 aria-selected:bg-surface-2',
                    // Stacked: one grid per card. The labels share the first track, so every value starts at
                    // one x; the name spans the label and value tracks, so it starts where the labels do.
                    // Nothing in a card ends in an ellipsis: a name, an email or a title cut to fit a
                    // table cell wraps instead (a CopyValue keeps its one line: its copy button holds it).
                    '@max-[40rem]:break-words @max-[40rem]:[&_.truncate:not([data-slot=copy-value]>*)]:whitespace-normal',
                    '@max-[40rem]:relative @max-[40rem]:grid @max-[40rem]:grid-cols-[fit-content(9rem)_minmax(0,1fr)_auto] @max-[40rem]:gap-x-4 @max-[40rem]:gap-y-1.5 @max-[40rem]:border-b @max-[40rem]:border-line @max-[40rem]:px-4 @max-[40rem]:py-3.5',
                  )}
                >
                  {columns.map((col) => {
                    const plain = !col.primary && !col.actions;
                    return (
                      <td
                        key={col.key}
                        data-label={typeof col.header === 'string' ? col.header : undefined}
                        className={cn(
                          'border-b border-line align-middle @min-[40rem]:h-14 @min-[40rem]:px-3 @min-[40rem]:first:ps-4 @min-[40rem]:last:pe-4',
                          alignClass(col.align),
                          col.primary && 'font-medium text-fg',
                          plain && 'text-fg-2',
                          col.actions && 'w-px whitespace-nowrap',
                          // Stacked: no cell borders or padding; the name first, the actions at the top end.
                          '@max-[40rem]:border-0 @max-[40rem]:text-start',
                          col.primary && '@max-[40rem]:col-span-2 @max-[40rem]:col-start-1 @max-[40rem]:row-start-1 @max-[40rem]:mb-1 @max-[40rem]:text-md',
                          col.actions && '@max-[40rem]:col-start-3 @max-[40rem]:row-start-1 @max-[40rem]:w-auto @max-[40rem]:self-start @max-[40rem]:-me-2',
                          // A label and its value: the label in the shared first track, the value across the rest.
                          plain &&
                            '@max-[40rem]:col-span-3 @max-[40rem]:grid @max-[40rem]:grid-cols-subgrid @max-[40rem]:items-baseline @max-[40rem]:text-sm @max-[40rem]:before:text-fg-3 @max-[40rem]:before:content-[attr(data-label)]',
                          col.hideWhenStacked && '@max-[40rem]:hidden',
                          col.lowPriority && 'max-xl:@min-[40rem]:hidden',
                          col.className,
                        )}
                      >
                        {plain ? (
                          // A box only on a phone (none on a computer): a value drawn centred for its column
                          // (a price over its struck-out price, a count over its bar) starts at the value x.
                          <div
                            data-slot="cell-value"
                            className="contents @max-[40rem]:col-span-2 @max-[40rem]:block @max-[40rem]:min-w-0 @max-[40rem]:*:min-w-0 @max-[40rem]:*:text-start @max-[40rem]:[&>.flex-col]:items-start"
                          >
                            {col.cell(row)}
                          </div>
                        ) : (
                          col.cell(row)
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
