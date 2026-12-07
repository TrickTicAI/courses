import { getTranslations } from 'next-intl/server';
import { eq } from 'drizzle-orm';
import { Download } from 'lucide-react';
import { AccountCard, Alert, LinkButton, art } from '@platform/ui';
import { AccountFrame } from '../../../platform/frame/learner';
import { requireViewer, pageMetadata, type PageProps } from '../../../platform/frame';
import { localeOf } from '../../../platform/i18n';
import { db } from '../../../platform/db';
import { erasureRequests } from '../db/schema';
import { DeleteControl } from './actions';
export const generateMetadata = pageMetadata('privacy');

/** A learner's own data: a copy to download, and the request to delete the account. */
export default async function Personal({ params }: PageProps) {
  const locale = localeOf((await params).locale),
    path = '/personal-data',
    person = await requireViewer(locale, path);
  const t = await getTranslations({ locale, namespace: 'privacy' });
  const [pending] = await db()
    .select()
    .from(erasureRequests)
    .where(eq(erasureRequests.userId, person.id));
  return (
    <AccountFrame locale={locale} path={path} title={t('title')} description={t('description')}>
      <AccountCard
        art={art.shield}
        title={t('copyTitle')}
        description={t('copyText')}
        footer={
          <LinkButton variant="secondary" href="/api/privacy/export" download>
            <Download aria-hidden />
            {t('download')}
          </LinkButton>
        }
      />
      <AccountCard
        tone="danger"
        title={t('details')}
        description={t('deleteText')}
        footer={pending ? undefined : <DeleteControl name={person.name} />}
      >
        {pending ? <Alert tone="info" title={t('requested')} role="status" /> : null}
      </AccountCard>
    </AccountFrame>
  );
}
