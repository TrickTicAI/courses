'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button, toast } from '@platform/ui';
export function OrderDocuments({ orderId }: { orderId: string }) {
  const t = useTranslations('billing.document'),
    errors = useTranslations('billing.errors');
  const [docs, setDocs] = useState<{ number: number; kind: 'invoice' | 'credit' }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const path = '/api/billing/orders/' + orderId + '/documents';
  async function download(number?: number) {
    setBusy(true);
    try {
      const key = sessionStorage.getItem('courses.order:' + orderId);
      const response = await fetch(number ? path + '/' + number : path, {
        headers: key ? { 'x-checkout-key': key } : undefined,
        cache: 'no-store',
      });
      if (!response.ok) throw Error();
      if (!number) {
        setDocs(await response.json());
        return;
      }
      const url = URL.createObjectURL(await response.blob()),
        a = document.createElement('a');
      a.href = url;
      a.download =
        (docs?.find((d) => d.number === number)?.kind ?? 'invoice') + '-' + number + '.pdf';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      toast.error(errors('internal_error'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-wrap gap-2">
      {docs ? (
        docs.map((d) => (
          <Button
            key={d.number}
            variant="secondary"
            disabled={busy}
            onClick={() => download(d.number)}
          >
            {t(d.kind)} {d.number}
          </Button>
        ))
      ) : (
        <Button variant="secondary" disabled={busy} onClick={() => download()}>
          {t('download')}
        </Button>
      )}
    </div>
  );
}
