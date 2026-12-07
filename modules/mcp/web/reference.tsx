import { CodeXml, FileJson } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Accordion, AccordionItem, AccordionPanel, AccordionTrigger, Badge, Container, LinkButton, Ltr, NavLinks, PageHeader } from '@platform/ui';
import { PublicFrame } from '../../../platform/frame/public';
import { one, pageMetadata, type PageProps } from '../../../platform/frame';
import { localeOf } from '../../../platform/i18n';
import { operations } from '../server/operations';

export const generateMetadata = pageMetadata('access-tokens.ref');

const permissions = Array.from(new Set(operations.map((operation) => operation.permission)));

export default async function Reference({ params, searchParams }: PageProps) {
  const locale = localeOf((await params).locale);
  const requested = one((await searchParams).scope);
  const scope = permissions.find((permission) => permission === requested) ?? 'read';
  const [t, op] = await Promise.all([
    getTranslations({ locale, namespace: 'access-tokens' }),
    getTranslations({ locale, namespace: 'mcp' }),
  ]);

  return (
    <PublicFrame locale={locale} path="/api-reference">
      <Container className="space-y-5 py-6 sm:py-8">
        <PageHeader
          icon={<CodeXml />}
          title={t('ref.title')}
          meta={t('ref.description')}
          actions={<LinkButton variant="secondary" href="/api/v1/openapi.json"><FileJson aria-hidden />{t('schema')}</LinkButton>}
        />
        <section className="min-w-0 rounded-lg bg-surface shadow-card">
          <nav aria-label={t('scopes')} className="h-12 border-b border-line px-4 sm:px-6">
            <NavLinks variant="underline" items={permissions.map((permission) => ({
              label: op('groups.' + permission),
              href: `/${locale}/api-reference?scope=${permission}`,
              current: permission === scope,
            }))} />
          </nav>
          <div className="p-4 sm:px-6 sm:py-5">
            <h2 className="mb-2 text-md font-semibold tracking-tight text-fg">{t('scope.' + scope)}</h2>
            <Accordion key={scope}>
              {operations.filter((v) => v.permission === scope).map((v) => (
                <AccordionItem key={v.name} value={v.name}>
                  <AccordionTrigger className="py-3">
                    <span className="flex flex-1 flex-wrap items-center gap-x-6 gap-y-1">
                      <span className="flex min-w-0 flex-wrap items-center gap-2 sm:w-80 sm:shrink-0">
                        <Badge tone="brand"><bdi>POST</bdi></Badge>
                        <Ltr className="font-mono text-sm text-fg">{'/api/v1/' + v.name}</Ltr>
                      </span>
                      <span className="hidden min-w-0 flex-1 text-start text-sm font-normal text-fg-2 sm:block">{op(v.name)}</span>
                    </span>
                  </AccordionTrigger>
                  <AccordionPanel>
                    <p className="mb-3 text-sm sm:hidden">{op(v.name)}</p>
                    <p className="mb-2 text-sm font-medium text-fg">{t('details')}</p>
                    <pre dir="ltr" className="max-h-80 max-w-full overflow-auto rounded-lg bg-surface-2 p-4 text-start text-xs text-fg">
                      {JSON.stringify(v.schema, null, 2)}
                    </pre>
                  </AccordionPanel>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </section>
      </Container>
    </PublicFrame>
  );
}
