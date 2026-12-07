import { getTranslations } from 'next-intl/server';
import { BadgeCheck } from 'lucide-react';
import { Badge, Container, EmptyState, LinkButton, PageHeader, Panel, art } from '@platform/ui';
import { verifyCertificate } from '../../server/certificates';
import { PublicFrame } from '../../../../platform/frame/public';
import { EventTime } from '../parts/time';
import { CopyLink, CopyNumber } from '../parts/copy-link';
import { attempt, pageLocale, pageMetadata } from '../lib/server';

type Props = { params: Promise<{ locale: string; id: string }> };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const lookup = (id: string) => (uuid.test(id) ? attempt(() => verifyCertificate(id)) : Promise.resolve({ ok: false as const }));

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const locale = await pageLocale(params);
  const t = await getTranslations({ locale, namespace: 'courses.verifyPage' });
  const outcome = await lookup(id);
  return pageMetadata({
    locale,
    path: `/verify/${id}`,
    title: outcome.ok ? t('validTitle', { course: outcome.value.course }) : t('invalidTitle'),
    description: outcome.ok ? t('description', { learner: outcome.value.learner, course: outcome.value.course }) : t('invalidText'),
    index: false,
  });
}

/** The public page printed on every certificate: who earned what, from which school, when. */
export default async function VerifyPage({ params }: Props) {
  const { id } = await params;
  const locale = await pageLocale(params);
  const t = await getTranslations({ locale, namespace: 'courses.verifyPage' });
  const outcome = await lookup(id);
  return (
    <PublicFrame locale={locale} path={`/verify/${id}`}>
      {outcome.ok ? (
        <Container className="space-y-5 py-6 sm:py-8">
          <PageHeader
            crumb={
              <div>
                <Badge tone="success">
                  <BadgeCheck aria-hidden />
                  {t('valid')}
                </Badge>
              </div>
            }
            title={<bdi>{outcome.value.course}</bdi>}
            meta={t('issuedBy', { school: outcome.value.school })}
          />
          <div className="grid items-start gap-4 lg:grid-cols-3 lg:gap-6">
            {/* The certificate is the page's one panel: the paper itself, with its number under it. */}
            <figure aria-label={t('certificate')} className="min-w-0 text-center lg:col-span-2">
              {/* Only the paper stays light in the dark theme, dimmed so it is not the brightest thing in view. */}
              <div
                data-theme="light"
                className="flex min-w-0 flex-col items-center justify-center rounded-lg border border-brand-soft bg-surface px-4 py-6 shadow-card sm:px-8 sm:py-10 dark:border-transparent dark:bg-surface-2"
              >
                <div className="flex max-w-full items-center justify-center gap-2 text-xs font-semibold text-brand-text sm:text-sm">
                  <span aria-hidden className="h-px w-6 shrink-0 bg-brand" />
                  <bdi className="break-words">{outcome.value.school}</bdi>
                  <span aria-hidden className="h-px w-6 shrink-0 bg-brand" />
                </div>
                <p className="mt-4 text-lg font-semibold tracking-tight text-fg sm:text-xl">{t('certificate')}</p>
                <p className="mt-4 text-sm text-fg-3 sm:mt-6">{t('awardedTo')}</p>
                <p dir="auto" className="max-w-full break-words text-2xl font-semibold tracking-tight text-fg sm:text-3xl">{outcome.value.learner}</p>
                <p dir="auto" className="mt-1 max-w-full break-words text-base text-fg-2 sm:text-md">{outcome.value.course}</p>
                {/* "Issued" and its date read as one fact, centred under the name like a signature line. */}
                <div className="mt-5 flex w-full items-center justify-center gap-3 border-t border-line-strong pt-4 sm:mt-8">
                  <img src={art.certificate} alt="" className="size-10 shrink-0 object-contain sm:size-12" />
                  <dl className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-sm">
                    <dt className="text-fg-3">{t('issued')}</dt>
                    <dd className="font-medium text-fg">
                      <EventTime start={outcome.value.issuedAt} locale={locale} dateOnly />
                    </dd>
                  </dl>
                </div>
              </div>
              {/* Label, number and copy button stay on one line; a narrow screen shortens the number, the copy button keeps all of it. */}
              <figcaption className="mt-3 flex min-w-0 items-center gap-2 text-start text-xs text-fg-3">
                <span className="shrink-0">{t('number')}</span>
                <bdi dir="ltr" title={outcome.value.id} className="min-w-0 truncate font-mono text-fg select-all">{outcome.value.id}</bdi>
                <CopyNumber value={outcome.value.id} label={t('copyNumber')} done={t('numberCopied')} failed={t('numberCopyFailed')} />
              </figcaption>
            </figure>
            <aside>
              <Panel title={t('share')} className="gap-3">
                <p className="text-sm leading-relaxed text-pretty text-fg-2">{t('shareText')}</p>
                <CopyLink label={t('copy')} done={t('copied')} failed={t('copyFailed')} />
              </Panel>
            </aside>
          </div>
        </Container>
      ) : (
        <EmptyState
          headingLevel={1}
          className="my-8 rounded-lg bg-surface shadow-card sm:my-12"
          art={art.search}
          title={t('invalidTitle')}
          description={t('invalidText')}
          action={
            <LinkButton variant="primary" href={`/${locale}`}>
              {t('home')}
            </LinkButton>
          }
        />
      )}
    </PublicFrame>
  );
}
