'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { CircleCheck, CircleX, Clock, ShieldAlert, Undo2 } from 'lucide-react';
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  EmptyState,
  Ltr,
  Timeline,
  toast,
  type TimelineItem,
  type TimelineTone,
} from '@platform/ui';
import { api } from '../../../platform/http/client';
import { errorCode, errorText, type Locale } from './format';
import { LocalTime } from './local-time';
import { type OrderStatus } from './orders-client';

type Event = { id: string; kind: string; status: string; at: string };

export function RefundButton({
  orderId,
  amount,
  email,
  course,
}: {
  orderId: string;
  amount: string;
  email: string;
  course: string;
}) {
  const t = useTranslations('orders');
  const errors = useTranslations('billing.errors');
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  async function refund() {
    setPending(true);
    try {
      const response = await api(window.location.origin).api.admin.billing.orders[
        ':orderId'
      ].refund.$post({ param: { orderId } });
      if (!response.ok) return toast.error(errorText(errors, await errorCode(response)));
      const { status } = await response.json();
      if (status === 'refunded') toast.success(t('refunded'));
      else if (status === 'refund_pending') toast.info(t('refundPending'));
      else toast.warning(t('disputed'));
      setOpen(false);
      router.refresh();
    } finally {
      setPending(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="danger-ghost" />}>
        <Undo2 aria-hidden className="icon-dir" />
        {t('refund')}
      </DialogTrigger>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{t('refundTitle')}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <DialogDescription>{t('refundText', { amount, email, course })}</DialogDescription>
        </DialogBody>
        <DialogFooter>
          <Button variant="danger" size="lg" onClick={refund} disabled={pending}>
            {t('refundConfirm', { amount })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const tones: Record<string, TimelineTone> = {
  pending: 'info',
  paid: 'success',
  cancelled: 'neutral',
  refunded: 'warning',
  disputed: 'danger',
};
const icons: Record<string, React.ComponentType<{ 'aria-hidden'?: boolean }>> = {
  pending: Clock,
  paid: CircleCheck,
  cancelled: CircleX,
  refunded: Undo2,
  disputed: ShieldAlert,
};

/** The order's history on a rail, oldest first: each event in its status colour with its time. */
export function OrderTimeline({ locale, events }: { locale: Locale; events: Event[] }) {
  const t = useTranslations('orders');
  const kinds = useTranslations('billing.events');
  const s = useTranslations('billing.status');
  if (!events.length) return <EmptyState size="sm" icon={<Clock aria-hidden />} title={t('noHistory')} />;
  const label = (kind: string) => {
    const key = kind.replaceAll('.', '_');
    return kinds.has(key) ? kinds(key) : <Ltr>{kind}</Ltr>;
  };
  const items: TimelineItem[] = events.map((e) => {
    const Icon = icons[e.status];
    return {
      id: e.id,
      title: label(e.kind),
      detail: s.has(e.status as OrderStatus) ? s(e.status as OrderStatus) : e.status,
      at: <LocalTime value={e.at} locale={locale} />,
      tone: tones[e.status] ?? 'neutral',
      icon: Icon ? <Icon aria-hidden /> : undefined,
    };
  });
  return <Timeline label={t('history')} items={items} />;
}
