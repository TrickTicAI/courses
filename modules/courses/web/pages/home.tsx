import { getTranslations } from 'next-intl/server';
import { ArrowRight } from 'lucide-react';
import { Container, CtaBand, EmptyState, LinkButton, Section, UiLink, art } from '@platform/ui';
import { calendar } from '../../server/events';
import { PublicFrame } from '../../../../platform/frame/public';
import { MembersOnly, VisitorsOnly } from '../../../../platform/frame/public-account';
import { getSetting } from '../../../../platform/settings';
import { CourseGrid } from '../parts/course-grid';
import { SessionList } from '../parts/session-list';
import { catalogueItems, type PriceSlot } from '../lib/catalogue-items';
import { pageLocale, pageMetadata, school } from '../lib/server';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props) {
  const locale = await pageLocale(params);
  const t = await getTranslations({ locale, namespace: 'courses.home' });
  const { name } = await school();
  return pageMetadata({ locale, path: '', title: name, description: t('description', { name }) });
}

/**
 * The school's welcome, featured courses and upcoming sessions share the visitor's public frame.
 */
export default async function HomePage({ params, price }: Props & { price?: PriceSlot }) {
  const locale = await pageLocale(params);
  const t = await getTranslations({ locale, namespace: 'courses.home' });
  const frame = await getTranslations({ locale, namespace: 'core.frame' });
  const signup = await getSetting('auth.signup');
  const { name } = await school();
  const now = new Date();
  const [catalogue, events] = await Promise.all([
    catalogueItems(locale, price),
    calendar(undefined, now, new Date(+now + 60 * 86400000), locale),
  ]);
  const featured = catalogue.slice(0, 4);
  return (
    <PublicFrame locale={locale} path="">
      <Container className="flex flex-col gap-6 pb-8 sm:gap-9 sm:pb-12">
        <header className="mx-auto flex max-w-2xl flex-col items-center gap-2 pt-4 text-center sm:gap-3 sm:pt-8">
          <div aria-hidden="true" className="isolate flex h-16 items-end justify-center sm:h-24">
            <img src={art.video} alt="" className="-me-2 mb-1 size-12 -rotate-12 object-contain sm:size-16" />
            <img src={art.book} alt="" className="z-10 size-16 self-start object-contain sm:size-24" />
            <img src={art.certificate} alt="" className="-ms-2 mb-1 size-12 rotate-12 object-contain sm:size-16" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-balance text-fg sm:text-3xl">{t('title', { name })}</h1>
          <p className="text-base text-pretty text-fg-2 sm:text-md">{t('text')}</p>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <LinkButton variant="primary" size="lg" href={`/${locale}/courses`} art={art.book}>
              {t('browse')}
              <ArrowRight aria-hidden className="icon-dir" />
            </LinkButton>
            <MembersOnly>
              <LinkButton variant="link" className="min-h-11" href={`/${locale}/dashboard`}>{t('continue')}</LinkButton>
            </MembersOnly>
            <VisitorsOnly>
              <LinkButton variant="link" className="min-h-11" href={`/${locale}/sign-in`}>{frame('signIn')}</LinkButton>
            </VisitorsOnly>
          </div>
        </header>

        <Section
          prominent
          title={t('coursesTitle')}
          action={
            featured.length ? (
              <LinkButton variant="plain" size="sm" href={`/${locale}/courses`}>
                {t('viewAll')}
                <ArrowRight aria-hidden className="icon-dir" />
              </LinkButton>
            ) : undefined
          }
        >
          {featured.length ? (
            <CourseGrid locale={locale} items={featured} open={t('viewCourse')} columns={featured.length === 4 ? 4 : 3} />
          ) : (
            <EmptyState art={art.sprout} title={t('noCourses')} description={t('noCoursesText')} />
          )}
        </Section>

        {events.length ? (
          <Section
            prominent
            title={t('eventsTitle')}
            action={
              <LinkButton variant="plain" size="sm" href={`/${locale}/events`}>
                {t('allEvents')}
                <ArrowRight aria-hidden className="icon-dir" />
              </LinkButton>
            }
          >
            <SessionList locale={locale} sessions={events.slice(0, 4)} />
          </Section>
        ) : null}

        {signup ? (
          <VisitorsOnly>
            <CtaBand
              art={art.launch}
              title={t('ctaTitle')}
              description={t('ctaText')}
              action={
                <UiLink href={`/${locale}/register`} className="inline-flex min-h-11 items-center gap-2 rounded-sm px-3 font-semibold underline underline-offset-4">
                  {frame('register')}
                  <ArrowRight aria-hidden className="icon-dir size-4" />
                </UiLink>
              }
            />
          </VisitorsOnly>
        ) : null}
      </Container>
    </PublicFrame>
  );
}
