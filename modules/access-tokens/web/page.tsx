import { AdminFrame } from '../../../platform/frame/admin';
import { pageMetadata, viewer, type PageProps } from '../../../platform/frame';
import { localeOf } from '../../../platform/i18n';
import { headers } from 'next/headers';
import { bootstrap } from '../../../platform/settings/bootstrap';
import { listTokens } from '../server/service';
import { Developer } from './developer';
export const generateMetadata = pageMetadata('access-tokens.page');
export default async function Page({ params, searchParams }: PageProps) {
  const locale = localeOf((await params).locale),
    person = await viewer();
  const tab = (await searchParams).tab;
  const owner = person?.role === 'owner';
  // The first list comes with the page, so it paints without waiting for a request.
  const tokens = person
    ? (await listTokens(await headers())).map((row) => ({
        ...row,
        expiresAt: row.expiresAt?.toISOString() ?? null,
        revokedAt: row.revokedAt?.toISOString() ?? null,
        lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
      }))
    : null;
  return (
    <AdminFrame locale={locale} path="/admin/developer">
      <Developer
        initial={owner && (tab === 'ai' || tab === 'hooks') ? tab : 'tokens'}
        owner={owner}
        tokens={tokens}
        reference={'/' + locale + '/api-reference'}
        origin={new URL(bootstrap().APP_URL).origin}
      />
    </AdminFrame>
  );
}
