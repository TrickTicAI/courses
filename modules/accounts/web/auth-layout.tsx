import { getTranslations } from 'next-intl/server';
import { Award, BookOpen } from 'lucide-react';
import { AuthCard, LinkButton, art } from '@platform/ui';
import { listPublicCourses } from '../../courses';
import { AuthThemeForm } from '../../../platform/frame/auth-theme-form';
import { getSetting } from '../../../platform/settings';
import { PublicFrame } from '../../../platform/frame/public';
import { type Locale } from '../../../platform/frame';

/**
 * Sign-in, sign-up and recovery pages, and the pages an e-mail's stop link opens: the school's own
 * public header and footer around one card, as course schools sign people in, so the visitor never
 * leaves the site they came from.
 * On a computer the brand panel beside it shows the school's name and picture; on sign-in and
 * sign-up it also says what the school offers (its published courses and a certificate for each one
 * finished), which would read as a sales pitch to someone locked out or leaving.
 */
export async function AuthPage({
  locale,
  path,
  title,
  description,
  picture = art.lock,
  variant,
  footer,
  homeLink,
  offers: showOffers = false,
  children,
}: {
  locale: Locale;
  /** This page's path without the locale, for the language switch. */
  path: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  picture?: string;
  variant?: 'form' | 'notice';
  footer?: React.ReactNode;
  /** A way back to the school's home page under the page's action, for pages a message link opens. */
  homeLink?: boolean;
  /** Show what the school offers on the brand panel (sign-in and sign-up only). */
  offers?: boolean;
  children: React.ReactNode;
}) {
  const [schoolName, t, courses] = await Promise.all([
    getSetting('site.name'),
    getTranslations({ locale, namespace: 'accounts.panel' }),
    listPublicCourses(locale),
  ]);
  const offers = showOffers && courses.length
    ? [
        { icon: <BookOpen aria-hidden />, text: t('courses', { count: courses.length }) },
        { icon: <Award aria-hidden />, text: t('certificate') },
      ]
    : [];
  const frame = { locale, path, themeFormWrapper: AuthThemeForm };
  return (
    <PublicFrame {...frame} variant="compact">
      <AuthCard
        title={title}
        description={description}
        art={picture}
        schoolName={schoolName}
        tagline={courses.length ? t('tagline') : undefined}
        highlights={{ label: t('offers'), items: offers }}
        variant={variant}
        footer={footer}
      >
        {children}
        {homeLink ? <OutlineLinkButton href={`/${locale}`}>{t('backToSchool')}</OutlineLinkButton> : null}
      </AuthCard>
    </PublicFrame>
  );
}

/** A padded outlined link under a page's action: the way back, or a second way forward. */
export function OutlineLinkButton({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <LinkButton variant="secondary" block href={href} className="border border-line-field shadow-none">
      {children}
    </LinkButton>
  );
}
