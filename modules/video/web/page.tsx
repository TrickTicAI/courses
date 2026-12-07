import { getTranslations } from 'next-intl/server';
import { AdminFrame } from '../../../platform/frame/admin';
import { pageMetadata, type PageProps } from '../../../platform/frame';
import { localeOf } from '../../../platform/i18n';
import { PageBar, PageBody } from '@platform/ui';
import { Connections } from './connections';
export const generateMetadata = pageMetadata('video.page');
export default async function VideoSettings({ params }: PageProps) {
  const locale = localeOf((await params).locale);
  const t = await getTranslations({ locale, namespace: 'video' });
  return (
    <AdminFrame locale={locale} path="/admin/media" sectionPath="/admin/settings" pageName={t('page.title')} ownerOnly>
      <PageBar title={t('page.title')} info={t('page.description')} />
      <PageBody>
        <Connections />
      </PageBody>
    </AdminFrame>
  );
}
