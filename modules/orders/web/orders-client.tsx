'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import { Ellipsis, ExternalLink, Search, SlidersHorizontal, Tag, UserRound } from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  DataTable,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLinkItem,
  DropdownMenuTrigger,
  Field,
  FieldLabel,
  FormRow,
  Input,
  LinkButton,
  Ltr,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetTrigger,
  UiLink,
  type Column,
} from '@platform/ui';
import { money, type Locale } from './format';
import { LocalTime } from './local-time';

export type OrderStatus = 'pending' | 'paid' | 'cancelled' | 'refunded' | 'disputed';
export type OrderRow = {
  kind: 'course' | 'bundle' | 'membership' | 'instalment';
  id: string;
  title: string;
  userId: string | null;
  name?: string | null;
  email: string;
  amountMinor: number;
  originalMinor: number;
  currency: string;
  coupon: string | null;
  status: OrderStatus;
  createdAt: string;
};
type Values = {
  tz?: string;
  email?: string;
  status?: string;
  courseId?: string;
  coupon?: string;
  from?: string;
  to?: string;
};
const tones = {
  pending: 'info',
  paid: 'success',
  cancelled: 'neutral',
  refunded: 'warning',
  disputed: 'danger',
} as const;
const statuses = ['pending', 'paid', 'free', 'cancelled', 'refunded', 'disputed'] as const;
const ANY = 'any';

export function StatusBadge({ status, free }: { status: OrderStatus; free?: boolean }) {
  const t = useTranslations('billing.status');
  const o = useTranslations('orders');
  // A free enrolment was never charged, so it does not say "Paid".
  if (free && status === 'paid')
    return (
      <Badge tone="info" dot>
        {o('freeEnrolment')}
      </Badge>
    );
  return (
    <Badge tone={tones[status]} dot>
      {t(status)}
    </Badge>
  );
}

export function Amount({ locale, order }: { locale: Locale; order: OrderRow }) {
  const t = useTranslations('billing.common');
  return (
    <span className="inline-flex flex-col items-center">
      <span className="num font-medium text-fg">
        {order.amountMinor ? money(locale, order.amountMinor, order.currency) : t('free')}
      </span>
      {order.originalMinor > order.amountMinor ? (
        <s className="num text-sm text-fg-3">{money(locale, order.originalMinor, order.currency)}</s>
      ) : null}
    </span>
  );
}

const noSubscribe = () => () => {};
/** The browser's time zone, so the date filters cut days where the viewer's days begin. */
function TimeZoneField() {
  const zone = useSyncExternalStore(
    noSubscribe,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => '',
  );
  return zone ? <input type="hidden" name="tz" value={zone} /> : null;
}

function useWide() {
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const query = window.matchMedia('(min-width: 40rem)');
    const update = () => setWide(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return wide;
}

/**
 * The list's search: an e-mail search pill with a filter icon inside its end that opens the other
 * filters in a sheet (from the end on a computer, from the bottom on a phone). Both are plain GET forms.
 */
export function OrderSearch({
  locale,
  values,
  courses,
}: {
  locale: Locale;
  values: Values;
  courses: { id: string; title: string }[];
}) {
  const t = useTranslations('orders');
  const s = useTranslations('billing.status');
  const wide = useWide();
  const [status, setStatus] = useState(values.status ?? ANY);
  const [course, setCourse] = useState(values.courseId ?? ANY);
  const action = '/' + locale + '/admin/orders';
  const active = [values.courseId, values.coupon, values.from, values.to].filter(Boolean).length;
  const statusItems = [
    { label: t('anyStatus'), value: ANY },
    ...statuses.map((v) => ({ label: v === 'free' ? t('freeEnrolment') : s(v), value: v })),
  ];
  const courseItems = [
    { label: t('anyCourse'), value: ANY },
    ...courses.map((c) => ({ label: c.title, value: c.id })),
  ];
  const hidden = (skip: keyof Values) =>
    (Object.entries(values) as [keyof Values, string | undefined][])
      .filter(([key, value]) => key !== skip && key !== 'tz' && value)
      .map(([key, value]) => <input key={key} type="hidden" name={key} value={value} />);
  return (
    <div className="relative w-full min-w-0 sm:ms-auto sm:w-90">
      <form action={action} role="search" className="relative min-w-0">
        <Search
          aria-hidden
          className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-fg-3"
        />
        <Input
          type="search"
          name="email"
          defaultValue={values.email}
          aria-label={t('search')}
          placeholder={t('search')}
          className="rounded-full ps-10 pe-12"
        />
        {hidden('email')}
        <TimeZoneField />
      </form>
      <Sheet>
          <SheetTrigger
            render={
              <Button
                type="button"
                variant="plain"
                size="icon-sm"
                aria-label={active ? t('filtersActive', { count: active }) : t('filters')}
                className="absolute end-1.5 top-1/2 -translate-y-1/2"
              />
            }
          >
            <SlidersHorizontal aria-hidden />
            {active ? (
              <span aria-hidden className="absolute end-1 top-1 size-2 rounded-full bg-brand" />
            ) : null}
          </SheetTrigger>
          <SheetContent side={wide ? 'end' : 'bottom'} title={t('filtersTitle')}>
            <FilterForm
              action={action}
              values={values}
              status={status}
              setStatus={setStatus}
              course={course}
              setCourse={setCourse}
              statusItems={statusItems}
              courseItems={courseItems}
              active={active + (values.status ? 1 : 0)}
            />
          </SheetContent>
        </Sheet>
    </div>
  );
}

function FilterForm({
  action,
  values,
  status,
  setStatus,
  course,
  setCourse,
  statusItems,
  courseItems,
  active,
}: {
  action: string;
  values: Values;
  status: string;
  setStatus: (value: string) => void;
  course: string;
  setCourse: (value: string) => void;
  statusItems: { label: string; value: string }[];
  courseItems: { label: string; value: string }[];
  active: number;
}) {
  const t = useTranslations('orders');
  // The sheet sits in a portal, so its form is its own GET form.
  return (
    <form action={action} className="flex flex-col gap-5">
      {values.email ? <input type="hidden" name="email" value={values.email} /> : null}
      <TimeZoneField />
      {status !== ANY ? <input type="hidden" name="status" value={status} /> : null}
      {course !== ANY ? <input type="hidden" name="courseId" value={course} /> : null}
      <Field>
        <FieldLabel>{t('status')}</FieldLabel>
        <Select value={status} onValueChange={(v) => setStatus(String(v))} items={statusItems}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {statusItems.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field>
        <FieldLabel>{t('course')}</FieldLabel>
        <Select value={course} onValueChange={(v) => setCourse(String(v))} items={courseItems}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {courseItems.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field>
        <FieldLabel>{t('coupon')}</FieldLabel>
        <Input name="coupon" defaultValue={values.coupon} dir="ltr" maxLength={40} className="sm:max-w-56" />
      </Field>
      <FormRow>
        <Field>
          <FieldLabel>{t('from')}</FieldLabel>
          <Input type="date" name="from" defaultValue={values.from} />
        </Field>
        <Field>
          <FieldLabel>{t('to')}</FieldLabel>
          <Input type="date" name="to" defaultValue={values.to} />
        </Field>
      </FormRow>
      <div className="flex flex-col gap-2">
        <Button type="submit" variant="primary" size="lg" block>
          {t('apply')}
        </Button>
        {active ? (
          <LinkButton
            variant="plain"
            block
            href={action + (values.email ? '?email=' + encodeURIComponent(values.email) : '')}
          >
            {t('clear')}
          </LinkButton>
        ) : null}
      </div>
    </form>
  );
}

const kindIcon = { course: null, bundle: Tag, membership: null, instalment: null } as const;

export function OrderTable({ locale, orders }: { locale: Locale; orders: OrderRow[] }) {
  const t = useTranslations('orders');
  const common = useTranslations('billing.common');
  const base = '/' + locale + '/admin/orders';
  const columns: Column<OrderRow>[] = [
    {
      key: 'customer',
      header: t('customer'),
      primary: true,
      cell: (o) => (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={o.name || o.email} size="sm" decorative className="@max-[40rem]:hidden" />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="flex min-w-0 items-baseline gap-3">
              <UiLink
                href={base + '/' + o.id}
                className="min-w-0 flex-1 break-words rounded-xs font-medium text-fg outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
              >
                {o.name ? o.name : <Email value={o.email} />}
              </UiLink>
              {/* A phone row: the amount at the name's end, then the item, date and state on one line. */}
              <span className="num shrink-0 text-base font-semibold text-fg @min-[40rem]:hidden">
                {o.amountMinor ? money(locale, o.amountMinor, o.currency) : common('free')}
              </span>
            </span>
            {/* On a phone the date sits at the email line's end, under the amount, so it never wraps. */}
            <span className="flex min-w-0 items-baseline gap-3 text-sm font-normal text-fg-3">
              <span className="min-w-0 flex-1 break-words">
                {o.name ? <Email value={o.email} /> : !o.userId ? t('guest') : null}
              </span>
              <span className="shrink-0 whitespace-nowrap @min-[40rem]:hidden">
                <LocalTime value={o.createdAt} locale={locale} brief />
              </span>
            </span>
            <span className="mt-1.5 flex min-w-0 items-center gap-2 text-sm font-normal text-fg-2 @min-[40rem]:hidden">
              <bdi className="min-w-0 flex-1 break-words">{o.title}</bdi>
              <StatusBadge status={o.status} free={o.amountMinor === 0} />
            </span>
          </div>
        </div>
      ),
    },
    {
      key: 'course',
      header: t('item'),
      hideWhenStacked: true,
      cell: (o) => {
        const Icon = kindIcon[o.kind];
        return (
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-fg">{o.title}</span>
            {o.kind !== 'course' ? (
              <span className="flex items-center gap-1 text-sm text-fg-3">
                {Icon ? <Icon aria-hidden className="size-3.5" /> : null}
                {t(o.kind)}
              </span>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'amount',
      header: t('amount'),
      align: 'center',
      hideWhenStacked: true,
      cell: (o) => <Amount locale={locale} order={o} />,
    },
    {
      key: 'coupon',
      header: t('coupon'),
      align: 'center',
      hideWhenStacked: true,
      lowPriority: true,
      cell: (o) =>
        o.coupon ? (
          <Badge tone="outline">
            <Ltr>{o.coupon}</Ltr>
          </Badge>
        ) : (
          <span aria-hidden className="text-fg-3">
            –
          </span>
        ),
    },
    {
      key: 'status',
      header: t('status'),
      align: 'center',
      hideWhenStacked: true,
      cell: (o) => <StatusBadge status={o.status} free={o.amountMinor === 0} />,
    },
    {
      key: 'date',
      header: t('date'),
      align: 'center',
      hideWhenStacked: true,
      lowPriority: true,
      cell: (o) => (
        <span className="text-sm whitespace-nowrap">
          <LocalTime value={o.createdAt} locale={locale} />
        </span>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">{t('actions')}</span>,
      actions: true,
      cell: (o) => (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="plain"
                size="icon-sm"
                aria-label={t('actionsFor', { email: o.email })}
              />
            }
          >
            <Ellipsis aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuLinkItem render={<UiLink href={base + '/' + o.id} />}>
              <ExternalLink aria-hidden />
              {t('view')}
            </DropdownMenuLinkItem>
            <DropdownMenuLinkItem render={<UiLink href={base + '?email=' + encodeURIComponent(o.email)} />}>
              <UserRound aria-hidden />
              {t('sameCustomer')}
            </DropdownMenuLinkItem>
            {o.coupon ? (
              <DropdownMenuLinkItem render={<UiLink href={base + '?coupon=' + encodeURIComponent(o.coupon)} />}>
                <Tag aria-hidden />
                {t('sameCoupon')}
              </DropdownMenuLinkItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];
  return <DataTable caption={t('title')} columns={columns} rows={orders} rowKey={(o) => o.id} />;
}

/** An email that, short of room, wraps before its "@" (never inside the name or the domain). */
function Email({ value }: { value: string }) {
  const at = value.lastIndexOf('@');
  return (
    <Ltr>
      {at > 0 ? (
        <>
          {value.slice(0, at)}
          <wbr />
          {value.slice(at)}
        </>
      ) : (
        value
      )}
    </Ltr>
  );
}
