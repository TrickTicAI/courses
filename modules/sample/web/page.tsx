import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { viewer } from '../../../platform/frame';
import { api } from '../../../platform/http/client';
import { bootstrap } from '../../../platform/settings/bootstrap';
import { localeOf } from '../../../platform/i18n';
export default async function Sample({ params }: { params: Promise<{ locale: string }> }) {
  // The module template's page is a developer example: an installed school never serves it.
  if (process.env.NODE_ENV !== 'development') notFound();
  const locale = localeOf((await params).locale);
  // Even in development, only the school's staff can open it.
  const person = await viewer();
  if (!person || (person.role !== 'owner' && person.role !== 'admin')) notFound();
  const t = await getTranslations({ locale, namespace: 'sample' });
  const response = await api(bootstrap().APP_URL).api.sample.status[':locale'].$get({
    param: { locale },
  });
  if (!response.ok) throw new Error('Sample API unavailable');
  const { enabled } = await response.json();
  return (
    <main>
      <h1>{t('title')}</h1>
      {enabled && <p>{t('message')}</p>}
    </main>
  );
}
