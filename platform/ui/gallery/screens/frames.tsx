'use client';

import * as React from 'react';
import { ArrowRight, Bell, ExternalLink, RotateCw } from 'lucide-react';
import {
  AdminShell,
  Button,
  Card,
  Container,
  Cover,
  EmptyState,
  ErrorPage,
  Field,
  FieldLabel,
  IconButton,
  Input,
  LearnerShell,
  LinkButton,
  NotFoundPage,
  PageBar,
  PageBody,
  PageHeader,
  Progress,
  Section,
  AuthCard,
  StatTile,
  UiLink,
  WizardLayout,
  art,
} from '@platform/ui';
import type { Locale } from '../lib/locales';
import { AccountMenu, SitePublicFooter, SitePublicHeader, href, useFrame } from '../lib/frame-data';
import { BrandContext } from '../lib/gallery-state';

const t = {
  en: {
    welcome: 'Welcome back, Dana',
    continue: 'Continue where you stopped',
    resume: 'Continue',
    mine: 'My courses',
    explore: 'Find your next course',
    exploreText: 'Two more courses match what you are learning.',
    browse: 'Browse the catalog',
    notifications: 'Notifications',
    adminHello: 'Good morning, Maya',
    adminMeta: 'Here is your school today.',
    noSales: 'No sales yet today',
    noSalesText: 'Share a course link and your first sale shows up here.',
    copyLink: 'Copy a course link',
    wizardSteps: [
      { key: 'school', title: 'Your school', hint: 'Name and language' },
      { key: 'look', title: 'Its look', hint: 'Colour and logo' },
      { key: 'payments', title: 'Payments', hint: 'Connect Stripe' },
      { key: 'email', title: 'E-mail', hint: 'How mail is sent' },
      { key: 'launch', title: 'Launch', hint: 'Your first course' },
    ],
    wizardTitle: 'Pick your colour',
    wizardText: 'Buttons, links and highlights follow it, in light and dark. You can change it any time.',
    colour: 'Brand colour',
    hex: 'Colour code',
    back: 'Back',
    next: 'Continue',
    previewButton: 'Buy the course',
    previewLink: 'See all lessons',
    signInTitle: 'Sign in',
    signInText: 'Welcome back to Maya Ceramics.',
    email: 'E-mail',
    password: 'Password',
    forgot: 'Forgot your password?',
    signIn: 'Sign in',
    google: 'Continue with Google',
    or: 'or',
    noAccount: 'New here?',
    create: 'Create an account',
    errorTitle: 'Something went wrong',
    errorText: 'The page could not load. Your progress is saved.',
    retry: 'Try again',
    notFoundTitle: 'We could not find that page',
    notFoundText: 'It may have moved, or the link has a typo.',
    home: 'Back to the home page',
    sitePage: 'Every page of the public site sits between this header and footer.',
  },
  he: {
    welcome: 'טוב לראות אותך, דנה',
    continue: 'להמשיך מאיפה שעצרת',
    resume: 'להמשך',
    mine: 'הקורסים שלי',
    explore: 'הקורס הבא שלך',
    exploreText: 'עוד שני קורסים מתאימים למה שאת לומדת.',
    browse: 'לקטלוג',
    notifications: 'התראות',
    adminHello: 'בוקר טוב, מאיה',
    adminMeta: 'זה מה שקורה היום בבית הספר.',
    noSales: 'עוד אין מכירות היום',
    noSalesText: 'משתפים קישור לקורס, והמכירה הראשונה תופיע כאן.',
    copyLink: 'העתקת קישור לקורס',
    wizardSteps: [
      { key: 'school', title: 'בית הספר', hint: 'שם ושפה' },
      { key: 'look', title: 'המראה', hint: 'צבע ולוגו' },
      { key: 'payments', title: 'תשלומים', hint: 'חיבור Stripe' },
      { key: 'email', title: 'מייל', hint: 'איך נשלח דואר' },
      { key: 'launch', title: 'השקה', hint: 'הקורס הראשון' },
    ],
    wizardTitle: 'בוחרים צבע',
    wizardText: 'הכפתורים, הקישורים וההדגשות הולכים אחריו, בבהיר ובכהה. אפשר לשנות בכל זמן.',
    colour: 'צבע המותג',
    hex: 'קוד הצבע',
    back: 'חזרה',
    next: 'המשך',
    previewButton: 'לקניית הקורס',
    previewLink: 'לכל השיעורים',
    signInTitle: 'כניסה',
    signInText: 'טוב לראות אותך שוב בקרמיקה עם מאיה.',
    email: 'מייל',
    password: 'סיסמה',
    forgot: 'שכחת את הסיסמה?',
    signIn: 'כניסה',
    google: 'המשך עם Google',
    or: 'או',
    noAccount: 'פעם ראשונה כאן?',
    create: 'יצירת חשבון',
    errorTitle: 'משהו השתבש',
    errorText: 'הדף לא נטען. ההתקדמות שלך שמורה.',
    retry: 'לנסות שוב',
    notFoundTitle: 'לא מצאנו את הדף הזה',
    notFoundText: 'אולי הוא עבר מקום, או שיש טעות בקישור.',
    home: 'לדף הבית',
    sitePage: 'כל דף באתר הציבורי נמצא בין הכותרת הזו לתחתית.',
  },
};

export function PublicFrame({ locale }: { locale: Locale }) {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <SitePublicHeader locale={locale} />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <Container className="py-16">
          <EmptyState headingLevel={1} art={art.book} title={useFrame(locale).c.school.name} description={t[locale].sitePage} />
        </Container>
      </main>
      <SitePublicFooter locale={locale} />
    </div>
  );
}

export function LearnerFrame({ locale }: { locale: Locale }) {
  const { brand, places, c } = useFrame(locale);
  const s = t[locale];
  const [first, second] = c.courses;
  return (
    <LearnerShell
      brand={brand}
      places={places('home')}
      account={<AccountMenu locale={locale} />}
      headerActions={
        <IconButton label={s.notifications}>
          <Bell aria-hidden />
        </IconButton>
      }
    >
      <Container className="flex flex-col gap-10 py-8 sm:py-10">
        <PageHeader title={s.welcome} />
        <Card className="grid overflow-hidden md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
          <Cover art={art[first!.art]} className="md:aspect-auto md:h-full" />
          <div className="flex flex-col gap-4 p-6">
            <p className="text-sm font-medium text-brand-text">{s.continue}</p>
            <div className="flex flex-col gap-1">
              <h2 className="text-xl font-semibold text-fg">{first!.title}</h2>
              <p className="text-base text-fg-2">{c.lesson.title}</p>
            </div>
            <Progress value={first!.progress ?? 0} label={c.lesson.progress} showValue />
            <LinkButton variant="primary" href={href(locale, 'screens/lesson')} className="w-fit" art={art.video}>
              {s.resume}
            </LinkButton>
          </div>
        </Card>
        <Section title={s.mine} count={2}>
          <div className="grid gap-4 sm:grid-cols-2">
            {[first!, second!].map((course) => (
              <Card key={course.slug} interactive className="relative flex-row items-center gap-4 p-4">
                <Cover art={art[course.art]} ratio="square" className="w-20 shrink-0 rounded-md" />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <UiLink href={href(locale, 'screens/lesson')} className="truncate text-md font-semibold text-fg outline-none after:absolute after:inset-0">
                    {course.title}
                  </UiLink>
                  <Progress value={course.progress ?? 0} size="sm" aria-label={course.title} />
                </div>
                <span className="num text-sm text-fg-3">{course.progress}%</span>
              </Card>
            ))}
          </div>
        </Section>
        <Card id="profile" className="flex-row flex-wrap items-center gap-4 p-5">
          <img src={art.search} alt="" aria-hidden className="size-14 object-contain" />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <h2 className="text-md font-semibold text-fg">{s.explore}</h2>
            <p className="text-base text-fg-2">{s.exploreText}</p>
          </div>
          <LinkButton variant="secondary" href={href(locale, 'screens/course')}>
            {s.browse}
            <ArrowRight aria-hidden className="icon-dir" />
          </LinkButton>
        </Card>
      </Container>
    </LearnerShell>
  );
}

export function AdminFrame({ locale }: { locale: Locale }) {
  const { brand, adminGroups, adminTabs, c } = useFrame(locale);
  const s = t[locale];
  return (
    <AdminShell
      brand={brand}
      groups={adminGroups('home')}
      tabs={adminTabs('home')}
      account={<AccountMenu locale={locale} showName />}
      footer={
        <LinkButton variant="plain" size="icon-sm" href={href(locale, 'screens/home')} aria-label={c.admin.nav.site} title={c.admin.nav.site}>
          <ExternalLink aria-hidden />
        </LinkButton>
      }
    >
      <PageBar title={s.adminHello} meta={s.adminMeta} />
      <PageBody>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {c.admin.stats.map((stat, i) => (
            <StatTile key={stat.label} art={art[stat.art]} label={stat.label} detail={stat.detail} value={stat.value} trend={{ label: stat.trend, direction: i === 2 ? 'flat' : 'up' }} render={<a href={href(locale, 'screens/admin-courses')} />} />
          ))}
        </div>
        <Card id="sales">
          <EmptyState
            art={art.payments}
            title={s.noSales}
            description={s.noSalesText}
            action={
              <Button variant="primary" art={art.email}>
                {s.copyLink}
              </Button>
            }
          />
        </Card>
      </PageBody>
    </AdminShell>
  );
}

const SWATCHES = ['#0f7b6c', '#2563eb', '#c2410c', '#be185d', '#6d28d9', '#ca8a04', '#111827'];

export function WizardFrame({ locale }: { locale: Locale }) {
  const { brand } = useFrame(locale);
  const s = t[locale];
  const [galleryBrand, setGalleryBrand] = React.useContext(BrandContext);
  const color = galleryBrand ?? '#0f7b6c';
  return (
    <WizardLayout
      brand={brand}
      steps={s.wizardSteps}
      current={1}
      title={s.wizardTitle}
      description={s.wizardText}
      art={art.branding}
      footer={
        <>
          <LinkButton variant="ghost" href={href(locale, 'frames/sign-in')}>
            {s.back}
          </LinkButton>
          <LinkButton variant="primary" href={href(locale, 'frames/admin')}>
            {s.next}
            <ArrowRight aria-hidden className="icon-dir" />
          </LinkButton>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <fieldset className="flex flex-col gap-3">
          <legend className="pb-3 text-sm font-medium text-fg">{s.colour}</legend>
          <div className="flex flex-wrap gap-3">
            {SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={hex}
                aria-pressed={color.toLowerCase() === hex}
                onClick={() => setGalleryBrand(hex)}
                className="size-10 rounded-full shadow-[inset_0_0_0_1px_var(--line-strong)] ring-offset-2 ring-offset-surface outline-none aria-pressed:ring-2 aria-pressed:ring-fg focus-visible:ring-2 focus-visible:ring-ring"
                style={{ background: hex }}
              />
            ))}
          </div>
        </fieldset>
        <Field className="max-w-xs">
          <FieldLabel>{s.hex}</FieldLabel>
          <Input dir="ltr" value={color} onChange={(e) => /^#[0-9a-f]{6}$/i.test(e.target.value) && setGalleryBrand(e.target.value)} className="num" />
        </Field>
        <Card className="gap-4 p-5">
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary">{s.previewButton}</Button>
            <a href="#preview" className="text-base text-brand-text underline underline-offset-4">
              {s.previewLink}
            </a>
          </div>
          <Progress value={62} aria-label={s.previewButton} />
        </Card>
      </div>
    </WizardLayout>
  );
}

export function SignInFrame({ locale }: { locale: Locale }) {
  const s = t[locale];
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <SitePublicHeader locale={locale} />
    <AuthCard
      title={s.signInTitle}
      description={s.signInText}
      art={art.lock}
      footer={
        <>
          {s.noAccount}{' '}
          <UiLink href={href(locale, 'frames/sign-in')} className="font-medium text-brand-text underline underline-offset-4">
            {s.create}
          </UiLink>
        </>
      }
    >
      <form className="flex flex-col gap-5" onSubmit={(e) => e.preventDefault()}>
        <Button variant="secondary" size="lg" block>
          <svg aria-hidden viewBox="0 0 24 24" className="size-[1.125rem]">
            <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.8Z" />
            <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24Z" />
            <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1Z" />
            <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9Z" />
          </svg>
          {s.google}
        </Button>
        <div className="flex items-center gap-3 text-sm text-fg-3">
          <span className="h-px flex-1 bg-line" />
          {s.or}
          <span className="h-px flex-1 bg-line" />
        </div>
        <Field>
          <FieldLabel>{s.email}</FieldLabel>
          <Input type="email" dir="ltr" autoComplete="email" placeholder="dana@example.com" className="text-start rtl:text-end" />
        </Field>
        <Field>
          <div className="flex items-baseline justify-between gap-3">
            <FieldLabel>{s.password}</FieldLabel>
            <a href="#forgot" className="text-sm text-brand-text underline-offset-4 hover:underline">
              {s.forgot}
            </a>
          </div>
          <Input type="password" autoComplete="current-password" />
        </Field>
        <Button variant="primary" size="lg" block type="submit">
          {s.signIn}
        </Button>
      </form>
    </AuthCard>
      <SitePublicFooter locale={locale} />
    </div>
  );
}

export function ErrorFrame({ locale }: { locale: Locale }) {
  const s = t[locale];
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <SitePublicHeader locale={locale} />
      <ErrorPage
        art={art.unplugged}
        title={s.errorTitle}
        description={s.errorText}
        action={
          <Button variant="primary" size="lg">
            <RotateCw aria-hidden />
            {s.retry}
          </Button>
        }
      />
    </div>
  );
}

export function NotFoundFrame({ locale }: { locale: Locale }) {
  const s = t[locale];
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <SitePublicHeader locale={locale} />
      <NotFoundPage
        art={art.search}
        title={s.notFoundTitle}
        description={s.notFoundText}
        action={
          <LinkButton variant="primary" size="lg" href={href(locale, 'screens/home')}>
            {s.home}
          </LinkButton>
        }
      />
      <SitePublicFooter locale={locale} />
    </div>
  );
}
