'use client';

import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Search } from 'lucide-react';
import { Button, Container, EmptyState, Input, PageHeader, Pagination, art } from '@platform/ui';
import type { CourseCardItem } from '../lib/catalogue-items';
import { CourseGrid } from '../parts/course-grid';

type Props = { locale: string; items: CourseCardItem[] };

const pageSize = 12;

/**
 * The catalogue's search runs in the browser over the published list, so the
 * page is the same for everyone; the query stays in the address for sharing.
 */
export function CatalogueSearch({ locale, items }: Props) {
  const params = useSearchParams();
  const fromAddress = (params.get('q') ?? '').slice(0, 200);
  // The box owns its text: the address is updated in a transition, so reading
  // the value back from it would lag behind the keyboard. The address arriving
  // with one of our own writes is an echo; anything else (back, forward, a
  // link) is a navigation the box follows.
  const [query, setQueryText] = useState(fromAddress);
  const latest = useRef(fromAddress);
  const echoes = useRef(new Set<string>());
  useEffect(() => {
    if (fromAddress === latest.current) echoes.current.clear();
    else if (!echoes.current.delete(fromAddress)) {
      echoes.current.clear();
      latest.current = fromAddress;
      setQueryText(fromAddress);
    }
  }, [fromAddress]);
  function setQuery(value: string) {
    latest.current = value;
    echoes.current.add(value);
    setQueryText(value);
    const url = new URL(window.location.href);
    if (value) url.searchParams.set('q', value);
    else url.searchParams.delete('q');
    url.searchParams.delete('page');
    window.history.replaceState(null, '', url);
  }
  const typing = query !== fromAddress;
  const requested = typing ? 1 : Number(params.get('page'));
  const pageHref = (target: number) => {
    const next = new URLSearchParams(params.toString());
    if (query) next.set('q', query);
    else next.delete('q');
    if (target === 1) next.delete('page');
    else next.set('page', String(target));
    const search = next.toString();
    return `/${locale}/courses${search ? '?' + search : ''}`;
  };
  return <CatalogueView locale={locale} items={items} query={query} requested={requested} onQuery={setQuery} pageHref={pageHref} />;
}

/**
 * What the cached page carries before the address is known: the first page of
 * every course, so the grid is in the HTML for a first visit and for crawlers.
 */
export function CatalogueFirstPage({ locale, items }: Props) {
  return <CatalogueView locale={locale} items={items} query="" requested={1} pageHref={(target) => `/${locale}/courses${target === 1 ? '' : '?page=' + target}`} />;
}

function CatalogueView({
  locale,
  items,
  query,
  requested,
  onQuery,
  pageHref,
}: Props & { query: string; requested: number; onQuery?: (value: string) => void; pageHref: (target: number) => string }) {
  const t = useTranslations('courses.catalogue');
  const th = useTranslations('courses.home');
  const searchInput = useRef<HTMLInputElement>(null);
  const editable = Boolean(onQuery);
  useEffect(() => {
    // The browser may focus the cached field before the interactive one replaces it.
    if (editable && window.location.hash === '#catalogue-search' && document.activeElement === document.body) {
      searchInput.current?.focus();
    }
  }, [editable]);
  const q = query.trim().toLocaleLowerCase();
  const shown = q ? items.filter((c) => (c.title + ' ' + c.description).toLocaleLowerCase().includes(q)) : items;
  const pages = Math.ceil(shown.length / pageSize);
  const page = Math.max(1, Math.min(pages, Number.isSafeInteger(requested) ? requested : 1));
  return (
    <Container className="flex flex-col gap-4 py-6 sm:py-8">
      <PageHeader icon={<img src={art.book} alt="" className="size-7 object-contain" />} title={t('title')} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <form role="search" onSubmit={(e) => e.preventDefault()} className="relative w-full sm:w-80">
          <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-fg-3" />
          <Input
            type="search"
            id="catalogue-search"
            ref={searchInput}
            name="q"
            value={query}
            readOnly={!editable}
            maxLength={200}
            onChange={(e) => onQuery?.(e.target.value)}
            aria-label={t('search')}
            placeholder={t('search')}
            className="ps-10"
          />
        </form>
        <p role="status" className="text-sm text-fg-3">{t('count', { count: shown.length })}</p>
      </div>
      {shown.length ? (
        <CourseGrid
          locale={locale}
          items={shown.slice((page - 1) * pageSize, page * pageSize)}
          total={shown.length}
          open={th('viewCourse')}
          columns={4}
          headingLevel={2}
        />
      ) : q ? (
        <EmptyState
          headingLevel={2}
          icon={<Search />}
          title={t('noMatches', { q: query.trim() })}
          description={t('noMatchesText')}
          action={
            <Button variant="secondary" onClick={() => {
              onQuery?.('');
              searchInput.current?.focus();
            }}>
              {t('clear')}
            </Button>
          }
        />
      ) : (
        <EmptyState
          headingLevel={2}
          className="w-full max-w-none rounded-lg border border-dashed border-line bg-surface-2"
          art={art.sprout}
          title={t('empty')}
          description={t('emptyText')}
        />
      )}
      {pages > 1 ? <Pagination page={page} count={pages} hrefFor={pageHref} /> : null}
    </Container>
  );
}
