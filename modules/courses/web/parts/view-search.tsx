'use client';

import * as React from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import { Button, Sheet, SheetClose, SheetContent, SheetTrigger, Tab, Tabs, TabsList } from '@platform/ui';

export type ViewChoice<V extends string> = { value: V; label: string; count?: string };

/**
 * A list's search pill with its saved views. On a computer the views sit as tabs at the line's end;
 * on a phone they move behind a filter icon inside the search's end, which opens them in a bottom sheet.
 */
export function ViewSearch<V extends string>({
  label,
  query,
  onQueryChange,
  views,
  view,
  onViewChange,
  viewsLabel,
  filterLabel,
}: {
  label: string;
  query: string;
  onQueryChange: (value: string) => void;
  views: ViewChoice<V>[];
  view: V;
  onViewChange: (value: V) => void;
  viewsLabel: string;
  /** The filter icon's name, e.g. "Filter: Published". */
  filterLabel: string;
}) {
  const filtered = view !== views[0]?.value;
  return (
    <div data-slot="view-search" className="flex w-full flex-wrap items-center gap-2">
      <div className="relative min-w-0 flex-1 sm:max-w-sm">
        <Search aria-hidden className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-fg-3" />
        <input
          type="search"
          aria-label={label}
          placeholder={label}
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          className="h-9 w-full rounded-md border border-line-field bg-field ps-10 pe-4 text-base text-fg outline-none placeholder:text-fg-3 focus-visible:ring-2 focus-visible:ring-ring max-sm:pe-12 pointer-coarse:h-11"
        />
        <Sheet>
          <SheetTrigger
            render={
              <Button
                type="button"
                variant="plain"
                size="icon-sm"
                aria-label={filterLabel}
                className="absolute end-1.5 top-1/2 -translate-y-1/2 sm:hidden"
              />
            }
          >
            <SlidersHorizontal aria-hidden />
            {filtered ? <span aria-hidden className="absolute end-1 top-1 size-2 rounded-full bg-brand" /> : null}
          </SheetTrigger>
          <SheetContent side="bottom" title={viewsLabel}>
            <ul className="-mx-2 flex flex-col">
              {views.map((v) => (
                <li key={v.value}>
                  <SheetClose
                    render={
                      <button
                        type="button"
                        aria-pressed={v.value === view}
                        onClick={() => onViewChange(v.value)}
                        className="flex min-h-12 w-full items-center gap-3 rounded-md px-3 text-start text-base text-fg outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-brand-soft aria-pressed:font-medium"
                      />
                    }
                  >
                    <span className="min-w-0 flex-1 truncate">{v.label}</span>
                    {v.count !== undefined ? <span className="num text-sm text-fg-3">{v.count}</span> : null}
                  </SheetClose>
                </li>
              ))}
            </ul>
          </SheetContent>
        </Sheet>
      </div>
      <Tabs value={view} onValueChange={(v) => onViewChange(v as V)} className="min-w-0 max-sm:hidden sm:ms-auto">
        <TabsList aria-label={viewsLabel}>
          {views.map((v) => (
            <Tab key={v.value} value={v.value}>
              {v.label}
              {v.count !== undefined ? <span className="num text-xs font-medium text-fg-3">{v.count}</span> : null}
            </Tab>
          ))}
        </TabsList>
      </Tabs>
    </div>
  );
}
