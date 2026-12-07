'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Pencil } from 'lucide-react';
import {
  Badge,
  Button,
  Cover,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Field,
  FieldError,
  FieldLabel,
  Form,
  FormRow,
  LinkButton,
  Panel,
  InfoTip,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  art,
  toast,
} from '@platform/ui';
import { api } from '../../../platform/http/client';
import { commonCurrencies, errorCode, errorText, majorString, money, type Locale } from './format';

type Course = {
  courseId: string;
  title: string;
  status: 'draft' | 'published' | 'archived';
  amountMinor: number;
  currency: string;
  /** The course's own cover picture, if it has one. */
  cover?: string | null;
};

export function currencyChoices(preferred: string[]) {
  return [...new Set([...preferred, ...commonCurrencies])];
}

export function PriceList({
  locale,
  items,
  paymentsConnected,
  defaultCurrency,
}: {
  locale: Locale;
  items: Course[];
  paymentsConnected: boolean;
  defaultCurrency: string;
}) {
  const t = useTranslations('billing.prices');
  const common = useTranslations('billing.common');
  const [editing, setEditing] = useState<Course | null>(null);
  if (!items.length)
    return (
      <Panel>
        <EmptyState
          art={art.book}
          title={t('empty')}
          description={t('emptyText')}
          action={
            <LinkButton variant="secondary" href={'/' + locale + '/admin/courses'}>
              {t('toCourses')}
            </LinkButton>
          }
        />
      </Panel>
    );
  const priceText = (course: Course) =>
    course.amountMinor ? money(locale, course.amountMinor, course.currency) : common('free');
  const sale = (course: Course) => {
    if (course.status !== 'published') return <Badge tone="neutral">{t(course.status)}</Badge>;
    if (course.amountMinor === 0) return <Badge tone="info" dot>{t('free')}</Badge>;
    return paymentsConnected ? (
      <Badge tone="success" dot>
        {t('onSale')}
      </Badge>
    ) : (
      <Badge tone="warning" dot>
        {t('unavailable')}
      </Badge>
    );
  };
  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {items.map((c, index) => (
          <li key={c.courseId} className="min-w-0">
            {/* Each course by its own cover; its price is the card's button, so no two cards repeat one capsule. */}
            <section
              aria-labelledby={'price-' + c.courseId}
              className="flex h-full overflow-clip rounded-lg bg-surface shadow-card max-sm:items-center max-sm:gap-3 max-sm:p-3 sm:flex-col"
            >
              <Cover
                src={c.cover ?? undefined}
                title={c.title}
                priority={index < 4}
                className={
                  'shrink-0 max-sm:aspect-[4/3] max-sm:w-24 max-sm:max-h-none max-sm:rounded-md sm:aspect-video sm:max-h-none ' +
                  (c.status === 'published' ? '' : 'opacity-60 grayscale')
                }
              />
              <div className="flex min-w-0 flex-1 flex-col gap-2 sm:p-4">
                <h2 id={'price-' + c.courseId} className="line-clamp-2 text-card-title font-semibold break-words text-fg">
                  <bdi>{c.title}</bdi>
                </h2>
                <div className="flex min-w-0 items-center justify-between gap-3">
                  <span className="flex min-w-0">{sale(c)}</span>
                  <button
                    type="button"
                    // The name starts with the visible price (WCAG 2.5.3, label in name).
                    aria-label={priceText(c) + ', ' + t('editFor', { title: c.title })}
                    onClick={() => setEditing(c)}
                    className={
                      'group/price -me-2 inline-flex shrink-0 items-center gap-2 rounded-md px-2 py-1 outline-none transition-colors duration-(--motion-fast) hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring'
                    }
                  >
                    <span className={'num text-lg font-semibold tracking-tight ' + (c.amountMinor ? 'text-fg' : 'text-fg-2')}>
                      {priceText(c)}
                    </span>
                    <Pencil aria-hidden className="size-4 text-fg-3 transition-colors group-hover/price:text-fg" />
                  </button>
                </div>
              </div>
            </section>
          </li>
        ))}
      </ul>
      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        {editing ? (
          <PriceDialog
            key={editing.courseId}
            course={editing}
            defaultCurrency={defaultCurrency}
            onDone={() => setEditing(null)}
          />
        ) : null}
      </Dialog>
    </>
  );
}

function PriceDialog({
  course,
  defaultCurrency,
  onDone,
}: {
  course: Course;
  defaultCurrency: string;
  onDone: () => void;
}) {
  const t = useTranslations('billing.prices');
  const errors = useTranslations('billing.errors');
  const router = useRouter();
  const [currency, setCurrency] = useState(course.currency);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = String(new FormData(event.currentTarget).get('amount')).trim();
    setPending(true);
    setError(null);
    try {
      const response = await api(window.location.origin).api.admin.billing.courses[
        ':courseId'
      ].price.$put({ param: { courseId: course.courseId }, json: { amount, currency } });
      if (!response.ok) return setError(errorText(errors, await errorCode(response)));
      toast.success(t('saved'));
      onDone();
      router.refresh();
    } finally {
      setPending(false);
    }
  }
  const choices = currencyChoices([course.currency, defaultCurrency]);
  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{t('editTitle', { title: course.title })}</DialogTitle>
      </DialogHeader>
      <Form onSubmit={save} className="gap-5">
        <DialogBody>
          <FormRow>
            <Field invalid={error !== null}>
              <span className="flex min-h-6 items-center gap-1">
                <FieldLabel>{t('amount')}</FieldLabel>
                <InfoTip about={t('amount')}>{t('amountHint')}</InfoTip>
              </span>
              <Input
                name="amount"
                inputMode="decimal"
                required
                autoFocus
                pattern="(0|[1-9][0-9]{0,7})([.][0-9]{1,3})?"
                defaultValue={majorString(course.amountMinor, course.currency)}
                className="num"
                dir="ltr"
              />
              {error ? <FieldError match>{error}</FieldError> : null}
            </Field>
            <Field>
              <span className="flex min-h-6 items-center">
                <FieldLabel>{t('currency')}</FieldLabel>
              </span>
              <Select
                value={currency}
                onValueChange={(value) => setCurrency(String(value))}
                items={choices.map((code) => ({ label: code, value: code }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {choices.map((code) => (
                    <SelectItem key={code} value={code}>
                      {code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </FormRow>
        </DialogBody>
        <DialogFooter>
          <Button type="submit" variant="primary" size="lg" disabled={pending}>
            {t('save')}
          </Button>
        </DialogFooter>
      </Form>
    </DialogContent>
  );
}
