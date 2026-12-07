import { getTranslations } from 'next-intl/server';
import { type PageProps } from '../../../platform/frame/metadata';
import { localeOf } from '../../../platform/i18n';

// The page itself is composed in the app's route, inside the accounts module's sign-in layout.
export async function generateMetadata({ params }: PageProps) {
  const t = await getTranslations({
    locale: localeOf((await params).locale),
    namespace: 'broadcasts',
  });
  return {
    title: t('unsubscribe'),
    robots: { index: false, follow: false },
    referrer: 'no-referrer' as const,
  };
}
