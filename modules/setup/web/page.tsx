import { eq } from 'drizzle-orm';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { ArrowLeft, ArrowRight, CreditCard, Lock } from 'lucide-react';
import { Alert, Badge, Button, FactList, LinkButton, Ltr, ServiceMark, SetupWizard, art } from '@platform/ui';
import { db } from '../../../platform/db';
import { auditLog } from '../../../platform/db/schema';
import { localeOf } from '../../../platform/i18n';
import { bootstrap } from '../../../platform/settings/bootstrap';
import { one, otherLanguage, pageMetadata, schoolBrand, viewer, type PageProps } from '../../../platform/frame';
import { BrandingSection, EmailSection, GoogleSection, PaymentsSection, ProviderMark, RegionSection, SchoolPreview, SignupSection, ownerSite, previewCourses } from '../../settings';
import { setupStatus } from '../server/service';
import { ClaimForm, FinishButton, ResumeForm } from './forms';
import { PaymentsStep } from './payments';
import { STEPS, stepProgress, type Step } from './progress';

export const generateMetadata = pageMetadata('setup.page');

const FORM = 'setup-step';
// Each step its own picture; Google's step shows Google's own mark.
const pictures: Record<Step, React.ReactNode> = {
  account: art.lock,
  school: art.branding,
  region: art.globe,
  signup: art.shield,
  email: art.email,
  payments: art.payments,
  google: <ProviderMark service="google" className="size-12 sm:size-16" />,
  finish: art.launch,
};
const integrationMarks = {
  email: <ServiceMark service="smtp" size="md" decorative />,
  google: <ServiceMark service="google" size="md" decorative />,
};

export default async function SetupPage({ params, searchParams }: PageProps) {
  const locale = localeOf((await params).locale);
  const status = await setupStatus();
  if (status.state === 'completed') redirect('/' + locale);
  const requested = one((await searchParams).step);
  const [t, brand, person, language] = await Promise.all([
    getTranslations({ locale, namespace: 'setup' }),
    schoolBrand(locale),
    viewer(),
    // The installer prints the English address; the owner can carry on in the other language.
    otherLanguage(locale, '/setup' + (requested ? '?step=' + encodeURIComponent(requested) : '')),
  ]);
  const corner = language ? (
    <LinkButton variant="plain" size="sm" href={language.href} lang={language.lang}>
      {language.label}
    </LinkButton>
  ) : null;
  const steps = STEPS.map((key) => ({ key, title: t(`steps.${key}.title`), hint: t(`steps.${key}.hint`) }));
  const href = (step: Step) => `/${locale}/setup?step=${step}`;

  // Claiming: only with the installer's one-time code.
  if (status.state === 'unclaimed' || !person || person.role !== 'owner') {
    const claiming = status.state === 'unclaimed';
    return (
      <SetupWizard
        stepsLabel={t('title')}
        corner={corner}
        brand={brand}
        steps={steps}
        current={0}
        title={claiming ? t('claim.title') : t('resume.title')}
        description={claiming ? t('claim.lead') : t('resume.lead')}
        art={pictures.account}
        footer={
          <>
            <span className="max-sm:hidden" />
            {claiming && !status.codeConfigured ? null : (
              <Button variant="primary" type="submit" form={FORM} className="max-sm:w-full">
                {claiming ? t('claim.submit') : t('resume.submit')}
                <ArrowRight aria-hidden className="icon-dir" />
              </Button>
            )}
          </>
        }
      >
        {claiming && !status.codeConfigured ? (
          <Alert tone="warning" title={t('claim.noCode')}>
            {t('claim.noCodeText')}
          </Alert>
        ) : claiming ? (
          <ClaimForm id={FORM} locale={locale} next={href('school')} emailLocked={status.ownerEmailLocked} />
        ) : (
          <>
            {person ? (
              <Alert tone="warning" title={t('resume.notOwner')}>
                {t('resume.notOwnerText')}
              </Alert>
            ) : null}
            <ResumeForm id={FORM} locale={locale} next={href('school')} />
          </>
        )}
      </SetupWizard>
    );
  }

  const step = (STEPS.find((s) => s === requested && s !== 'account') ?? 'school') as Exclude<Step, 'account'>;
  const index = STEPS.indexOf(step);
  const nextStep = STEPS[index + 1];
  const previous = index > 1 ? STEPS[index - 1] : undefined;
  const requestHeaders = await headers();
  const [settings, saves, courses] = await Promise.all([
    ownerSite(requestHeaders),
    db().selectDistinct({ section: auditLog.subject }).from(auditLog).where(eq(auditLog.action, 'settings.update')),
    ['school', 'region', 'email'].includes(step) ? previewCourses(locale) : [],
  ]);
  const saved = new Set(saves.map((row) => row.section));
  const progress = stepProgress(step, saved, settings.integrations);
  // Until the languages step is saved, the language the owner sets up in stands for the school's.
  const schoolLanguage = saved.has('region') ? settings.region.defaultLanguage : locale;
  const rail = steps.map((item, i) => {
    const state = progress[i];
    return {
      ...item,
      state,
      hint: state === 'done' ? t('stepDone') : state === 'skipped' ? t('finish.later') : item.hint,
      // The account is claimed once; every later step can be opened again before launch.
      href: item.key === 'account' ? undefined : href(item.key),
    };
  });
  const next = nextStep ? href(nextStep) : undefined;

  // Back keeps its word on a phone too: an arrow alone reads as a decoration there. On a phone the
  // main button takes the first row, Back and Skip share the second.
  const back = previous ? (
    <LinkButton variant="ghost" href={href(previous)} className="me-auto">
      <ArrowLeft aria-hidden className="icon-dir" />
      {t('back')}
    </LinkButton>
  ) : (
    <span className="me-auto max-sm:hidden" />
  );
  const footer =
    step === 'finish' ? (
      <>
        {back}
        <FinishButton locale={locale} label={t('finish.submit')} />
      </>
    ) : (
      <>
        {back}
        <LinkButton variant="ghost" href={next!} className={previous ? undefined : 'max-sm:mx-auto'}>
          {step === 'email' && settings.integrations.smtp ? t('continue') : t('skip')}
        </LinkButton>
        <Button variant="primary" type="submit" form={FORM} className="max-sm:order-first max-sm:w-full">
          {t('saveContinue')}
          <ArrowRight aria-hidden className="icon-dir" />
        </Button>
      </>
    );

  // The last step shows the school itself; the rocket waits on the button that opens it.
  const schoolMark = settings.branding.logo ? (
    <img src={settings.branding.logo} alt="" className="size-14 rounded-xl object-contain sm:size-20" />
  ) : (
    <span className="grid size-14 place-items-center rounded-xl bg-school text-2xl font-bold text-on-school shadow-card sm:size-20 sm:text-4xl">
      {settings.branding.name.trim().charAt(0)}
    </span>
  );
  const google = step === 'google' ? await getTranslations({ locale: 'en', namespace: 'settings.google' }) : undefined;

  const paid = settings.integrations.stripe || settings.integrations.grow;
  const providerConnected = step === 'payments' ? paid : step === 'google' ? settings.integrations.google : undefined;
  const connection = providerConnected === undefined ? undefined : await getTranslations({ locale, namespace: 'settings.ui' });
  const labels = step === 'finish' ? await getTranslations({ locale }) : undefined;
  const section = {
    school: <BrandingSection formId={FORM} next={next} initial={settings.branding} />,
    region: (
      <RegionSection
        formId={FORM}
        next={next}
        // Until the step is saved, an owner setting up in Hebrew starts from Hebrew and shekels.
        initial={
          !saved.has('region') && locale === 'he' && settings.region.languages.includes('he')
            ? { ...settings.region, defaultLanguage: 'he', currency: 'ILS' }
            : settings.region
        }
      />
    ),
    signup: <SignupSection formId={FORM} next={next} initial={settings.signup} mail={settings.integrations.smtp} />,
    email: <EmailSection formId={FORM} next={next} initial={settings.smtp} locale={locale} testTo={person.email} />,
    payments: (
        <PaymentsStep
          formId={FORM}
          next={next}
          stripe={settings.integrations.stripe}
          grow={settings.integrations.grow}
          growFirst={settings.region.currency === 'ILS' || schoolLanguage === 'he'}
          stripeForm={
            <PaymentsSection
              formId={FORM}
              next={next}
              connected={settings.integrations.stripe}
              webhookUrl={new URL('/api/billing/webhook', bootstrap().APP_URL).href}
            />
          }
        />
    ),
    google: (
      <GoogleSection
        formId={FORM}
        next={next}
        clientId={settings.googleClientId}
        consoleTerms={google && { callback: google('callback'), clientId: google('clientId'), clientSecret: google('clientSecret') }}
        callbackUrl={new URL('/api/auth/callback/google', bootstrap().APP_URL).href}
      />
    ),
    finish: labels && (
      <div className="flex flex-col gap-6">
        <div className="grid items-stretch gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <section aria-labelledby="finish-school" className="flex flex-col overflow-clip rounded-lg ring-1 ring-line">
            <div className="flex flex-col gap-0.5 bg-brand-soft/60 px-5 py-4">
              <h2 id="finish-school" className="text-xs font-medium text-fg-2">
                {t('finish.summary')}
              </h2>
              <span dir="auto" className="text-md font-semibold break-words">
                {settings.branding.name}
              </span>
            </div>
            <FactList
              className="grid-cols-[minmax(0,1fr)_auto] gap-x-4 p-5 text-sm [&_dd]:text-end [&_dd]:font-medium"
              items={[
                { label: labels('settings.region.default'), value: labels(`accounts.languages.${settings.region.defaultLanguage}`) },
                { label: t('finish.currency'), value: <Ltr>{settings.region.currency}</Ltr> },
                // A skipped languages step leaves the school on the defaults above; say so and offer the step.
                ...(saved.has('region')
                  ? []
                  : [
                      {
                        label: t('finish.notChosen'),
                        value: (
                          <a href={href('region')} className="font-medium text-fg underline underline-offset-4 hover:text-fg-2">
                            {t('finish.choose')}
                          </a>
                        ),
                      },
                    ]),
                { label: labels('settings.signup.who'), value: labels(`settings.signup.modes.${settings.signup.mode}`) },
              ]}
            />
          </section>
          <section aria-labelledby="finish-connections" className="flex flex-col">
            <h2 id="finish-connections" className="pb-1 text-sm font-medium text-fg-2">
              {t('finish.connections')}
            </h2>
            <ul className="flex flex-col divide-y divide-line">
              {(
                [
                  ['email', settings.integrations.smtp, null],
                  ['payments', paid, settings.integrations.grow ? 'Grow' : settings.integrations.stripe ? 'Stripe' : null],
                  ['google', settings.integrations.google, null],
                ] as const
              ).map(([key, on, provider]) => (
                <li key={key} className="flex min-h-16 items-center gap-3 py-2.5">
                  {key === 'payments' ? (
                    provider ? (
                      <ServiceMark service={provider === 'Grow' ? 'grow' : 'stripe'} size="md" decorative />
                    ) : (
                      // No provider yet: a neutral tile like the e-mail one, never a 3D picture among marks.
                      <span aria-hidden className="inline-flex size-9 shrink-0 items-center justify-center rounded-md bg-surface-2 text-fg-2 ring-1 ring-line ring-inset">
                        <CreditCard className="size-5" />
                      </span>
                    )
                  ) : (
                    integrationMarks[key]
                  )}
                  <span className="min-w-0 flex-1 text-base font-medium">{t(`steps.${key}.title`)}</span>
                  {on ? (
                    <Badge tone="success" dot>
                      {provider ? t('finish.via', { name: provider }) : t('finish.connected')}
                    </Badge>
                  ) : (
                    <LinkButton variant="secondary" size="sm" href={href(key)}>
                      {t('finish.setUp')}
                      <span className="sr-only"> {t(`steps.${key}.title`)}</span>
                    </LinkButton>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </div>
        <p className="flex items-center gap-2 text-sm text-fg-2">
          <Lock aria-hidden className="size-4 shrink-0" />
          {t('finish.lockText')}
        </p>
      </div>
    ),
  }[step];

  return (
    <SetupWizard
      stepsLabel={t('title')}
      corner={corner}
      brand={brand}
      steps={rail}
      current={index}
      title={t(`steps.${step}.heading`)}
      celebrate={step === 'finish'}
      status={connection && (
        <Badge tone={providerConnected ? 'success' : 'neutral'} dot>
          {connection(providerConnected ? 'connected' : 'notConnected')}
        </Badge>
      )}
      description={step === 'signup' || step === 'email' ? t(`steps.${step}.subtitle`) : t(`steps.${step}.lead`)}
      art={step === 'finish' ? schoolMark : pictures[step]}
      footer={footer}
    >
      <SchoolPreview school={{ ...settings.branding, host: new URL(bootstrap().APP_URL).host, courses }}>{section}</SchoolPreview>
    </SetupWizard>
  );
}
