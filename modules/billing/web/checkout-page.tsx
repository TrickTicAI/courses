import { Card, Container } from '@platform/ui';
import { getTranslations } from 'next-intl/server';
import { PublicFrame } from '../../../platform/frame/public';
import { viewer } from '../../../platform/frame';
import type { Locale } from './format';
import { CheckoutStatus } from './checkout-client';

export async function screenMetadata(locale: Locale) {
  const t = await getTranslations({ locale, namespace: 'billing.checkout' });
  return { title: t('title'), robots: { index: false } };
}

/** Where Stripe returns the buyer, and where free enrolment lands: the order's live state. */
export default async function CheckoutScreen({
  locale,
  orderId,
  searchParams,
}: {
  locale: Locale;
  orderId: string;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const search = await searchParams;
  return (
    <PublicFrame locale={locale} path={'/checkout/' + orderId}>
      <Container className="flex justify-center py-8 sm:py-12">
        <Card className="w-full max-w-lg">
          <CheckoutStatus
            locale={locale}
            orderId={orderId}
            returned={search.return === 'cancel' ? 'cancel' : search.return === 'success' ? 'success' : null}
            claim={search.claim === 'existing'}
            signedIn={!!(await viewer())}
          />
        </Card>
      </Container>
    </PublicFrame>
  );
}
