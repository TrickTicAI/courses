import { direction } from '../../../platform/i18n/locales';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Container, EmptyState, NavLinks, PageHeader, Prose, art } from '@platform/ui';
import { localeOf } from '../../../platform/i18n';
import { getSetting } from '../../../platform/settings';
import { PublicFrame } from '../../../platform/frame/public';
import { type PageProps } from '../../../platform/frame';
import type { Block, LegalDocument, Span } from '../document';

type Page = 'terms' | 'privacy' | 'accessibility';

function Spans({ spans }: { spans: Span[] }) {
  return spans.map((s, i) => {
    let node: React.ReactNode = s.text;
    if (s.italic) node = <em>{node}</em>;
    if (s.bold) node = <strong>{node}</strong>;
    if (s.href && /^https?:\/\//i.test(s.href))
      node = (
        <a href={s.href} rel="noopener noreferrer nofollow">
          {node}
        </a>
      );
    return <span key={i}>{node}</span>;
  });
}

/** Renders the document's blocks; consecutive bullets become one list. */
export function LegalBody({ doc }: { doc: LegalDocument }) {
  const groups: (Block | Block[])[] = [];
  for (const block of doc) {
    const last = groups.at(-1);
    if (block.type === 'bullet' && Array.isArray(last)) last.push(block);
    else groups.push(block.type === 'bullet' ? [block] : block);
  }
  return groups.map((g, i) =>
    Array.isArray(g) ? (
      <ul key={i}>
        {g.map((b, j) => (
          <li key={j}>
            <Spans spans={b.spans} />
          </li>
        ))}
      </ul>
    ) : g.type === 'heading' ? (
      <h2 key={i}>
        <Spans spans={g.spans} />
      </h2>
    ) : (
      <p key={i}>
        <Spans spans={g.spans} />
      </p>
    ),
  );
}

export function legalPage(page: Page) {
  async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
    const t = await getTranslations({ locale: localeOf((await params).locale), namespace: 'settings.legalPages' });
    return { title: t(page), description: t(page + 'Description') };
  }
  async function LegalPage({ params }: PageProps) {
    const locale = localeOf((await params).locale);
    const [t, legal, fallback] = await Promise.all([
      getTranslations({ locale, namespace: 'settings.legalPages' }),
      getSetting('settings.legal'),
      getSetting('site.locale'),
    ]);
    // Show the default language's text while this language's version is not written yet.
    const own = legal[page][locale] ?? [];
    const lang = own.length ? locale : fallback;
    const doc = own.length ? own : legal[page][fallback] ?? [];
    return (
      <PublicFrame locale={locale} path={'/' + page}>
        <Container className="flex flex-col gap-5 py-6 sm:py-8">
          <PageHeader icon={<img src={art.legal} alt="" className="size-7 object-contain" />} title={t(page)} meta={t(page + 'Description')} />
          <div className="w-full rounded-lg bg-surface shadow-card">
            <nav aria-label={t('all')} className="h-12 border-b border-line px-5 sm:px-8">
              <NavLinks
                variant="underline"
                items={(['terms', 'privacy', 'accessibility'] as const).map((p) => ({
                  label: t(`${p}Short`),
                  href: `/${locale}/${p}`,
                  current: p === page,
                }))}
              />
            </nav>
            {doc.length ? (
              <article lang={lang} dir={direction(lang)} className="px-5 py-6 sm:px-8 sm:py-8">
                {/* The document's headings rank under the page title: one h1, then smaller section headings. */}
                <Prose className="[&>:first-child]:mt-0 [&_h2]:text-lg">
                  <LegalBody doc={doc} />
                </Prose>
              </article>
            ) : (
              <EmptyState headingLevel={2} size="sm" title={t('empty')} description={t('emptyText')} />
            )}
          </div>
        </Container>
      </PublicFrame>
    );
  }
  return { generateMetadata, LegalPage };
}
