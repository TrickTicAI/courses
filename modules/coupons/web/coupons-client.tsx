'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Check, Copy, Ellipsis, ListFilter, Search, Shuffle, SlidersHorizontal } from 'lucide-react';
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLinkItem,
  DropdownMenuTrigger,
  FieldGrid,
  InfoTip,
  Panel,
  Progress,
  UiLink,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  EmptyState,
  LinkButton,
  Field,
  FieldError,
  FieldLabel,
  Form,
  FormRow,
  Input,
  Ltr,
  Pagination,
  RadioCard,
  RadioGroup,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetTrigger,
  art,
  toast,
} from '@platform/ui';
import { api } from '../../../platform/http/client';
import { commonCurrencies, dayStart, errorCode, errorText, money, type Locale } from './format';
import { LocalTime } from './local-time';

type Course = { id: string; title: string };
type Coupon = {
  code: string;
  courseId: string | null;
  kind: 'percent' | 'fixed';
  value: number;
  currency: string | null;
  startsAt: string | null;
  endsAt: string | null;
  maxUses: number | null;
  used: number;
  reserved: number;
};
const ALL = 'all';

export function NewCoupon({
  courses,
  defaultCurrency,
}: {
  courses: Course[];
  defaultCurrency: string;
}) {
  const t = useTranslations('coupons');
  const errors = useTranslations('billing.errors');
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<'percent' | 'fixed'>('percent');
  const [currency, setCurrency] = useState(defaultCurrency);
  const [course, setCourse] = useState(ALL);
  const [error, setError] = useState<{ field: string; text: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [code, setCode] = useState('');
  const currencies = [...new Set([defaultCurrency, ...commonCurrencies])];
  const courseItems = [
    { label: t('allCourses'), value: ALL },
    ...courses.map((c) => ({ label: c.title, value: c.id })),
  ];

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? '').trim();
    const restrictions = {
      code: text('code'),
      courseId: course === ALL ? undefined : course,
      startsAt: text('starts') ? dayStart(text('starts')) : undefined,
      // The chosen end day is the last day the coupon works.
      endsAt: text('ends') ? dayStart(text('ends'), 1) : undefined,
      maxUses: text('maxUses') ? Number(text('maxUses')) : undefined,
    };
    setPending(true);
    setError(null);
    try {
      const response = await api(window.location.origin).api.admin.coupons.$post({
        json:
          kind === 'percent'
            ? { ...restrictions, kind, percent: Number(text('percent')) }
            : { ...restrictions, kind, amount: text('amount'), currency },
      });
      if (!response.ok) {
        const code = await errorCode(response);
        const field =
          code === 'coupon_exists'
            ? 'code'
            : code === 'invalid_amount'
              ? 'value'
              : code === 'invalid_period'
                ? 'ends'
                : 'form';
        return setError({ field, text: errorText(errors, code) });
      }
      const { code } = await response.json();
      toast.success(t('created', { code }));
      setOpen(false);
      setCode('');
      setKind('percent');
      setCourse(ALL);
      router.refresh();
    } finally {
      setPending(false);
    }
  }
  const fieldError = (field: string) =>
    error?.field === field ? <FieldError match>{error.text}</FieldError> : null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError(null);
      }}
    >
      <DialogTrigger render={<Button variant="primary" art={art.ticket} />}>
        {t('new')}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('newTitle')}</DialogTitle>
        </DialogHeader>
        <Form onSubmit={create} className="gap-5">
          <DialogBody>
            <Field invalid={error?.field === 'code'}>
              <span className="flex min-h-6 items-center gap-1">
                <FieldLabel>{t('code')}</FieldLabel>
                <InfoTip about={t('code')}>{t('codeHint')}</InfoTip>
              </span>
              <div className="flex gap-2">
                <Input
                  name="code"
                  required
                  maxLength={40}
                  pattern="[A-Za-z0-9_\-]+"
                  autoComplete="off"
                  spellCheck={false}
                  dir="ltr"
                  value={code}
                  onChange={(event) => setCode(event.target.value.toUpperCase())}
                  className="font-medium tracking-wide"
                />
                <Button type="button" variant="secondary" onClick={() => setCode(randomCode())}>
                  <Shuffle aria-hidden />
                  {t('generate')}
                </Button>
              </div>
              {fieldError('code')}
            </Field>
            <RadioGroup
              value={kind}
              onValueChange={(value) => setKind(value as 'percent' | 'fixed')}
              aria-label={t('kind')}
              className="grid gap-3 sm:grid-cols-2"
            >
              <RadioCard value="percent" title={t('percent')} description={t('percentText')} />
              <RadioCard value="fixed" title={t('fixed')} description={t('fixedText')} />
            </RadioGroup>
            {kind === 'percent' ? (
              <Field invalid={error?.field === 'value'}>
                <FieldLabel>{t('percentValue')}</FieldLabel>
                <Input
                  name="percent"
                  type="number"
                  min={1}
                  max={100}
                  step={1}
                  required
                  className="num sm:max-w-32"
                />
                {fieldError('value')}
              </Field>
            ) : (
              <FormRow>
                <Field invalid={error?.field === 'value'}>
                  <FieldLabel>{t('amount')}</FieldLabel>
                  <Input
                    name="amount"
                    inputMode="decimal"
                    required
                    pattern="(0|[1-9][0-9]{0,7})([.][0-9]{1,3})?"
                    className="num"
                    dir="ltr"
                  />
                  {fieldError('value')}
                </Field>
                <Field>
                  <FieldLabel>{t('currency')}</FieldLabel>
                  <Select
                    value={currency}
                    onValueChange={(value) => setCurrency(String(value))}
                    items={currencies.map((code) => ({ label: code, value: code }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {currencies.map((code) => (
                        <SelectItem key={code} value={code}>
                          {code}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </FormRow>
            )}
            <Field>
              <FieldLabel>{t('course')}</FieldLabel>
              <Select
                value={course}
                onValueChange={(value) => setCourse(String(value))}
                items={courseItems}
              >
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
            <FieldGrid className="sm:grid-cols-3">
              <Field>
                <span className="flex min-h-6 items-center gap-1">
                  <FieldLabel optional={t('optional')}>{t('starts')}</FieldLabel>
                </span>
                <Input name="starts" type="date" />
              </Field>
              <Field invalid={error?.field === 'ends'}>
                <span className="flex min-h-6 items-center gap-1">
                  <FieldLabel optional={t('optional')}>{t('ends')}</FieldLabel>
                  <InfoTip about={t('ends')}>{t('endsHint')}</InfoTip>
                </span>
                <Input name="ends" type="date" />
                {fieldError('ends')}
              </Field>
              <Field>
                <span className="flex min-h-6 items-center gap-1">
                  <FieldLabel optional={t('optional')}>{t('maxUses')}</FieldLabel>
                  <InfoTip about={t('maxUses')}>{t('maxUsesHint')}</InfoTip>
                </span>
                <Input name="maxUses" type="number" min={1} step={1} className="num" />
              </Field>
            </FieldGrid>
            {error?.field === 'form' ? (
              <Field invalid>
                <FieldError match>{error.text}</FieldError>
              </Field>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button type="submit" variant="primary" size="lg" disabled={pending}>
              {t('create')}
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function randomCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => letters[b % letters.length]).join('');
}

export type CouponView = { key: string; label: string; display: string; href: string; current: boolean; tone: string };

/**
 * The search pill: a plain GET form on the code; Enter searches. On a phone the views (all, active,
 * scheduled, ended) open from the filter icon inside its end as a bottom sheet instead of a row of chips.
 */
export function CouponSearch({
  action,
  view,
  value,
  views,
}: {
  action: string;
  view?: string;
  value?: string;
  views: CouponView[];
}) {
  const t = useTranslations('coupons');
  const filtered = views.some((v) => v.current && v.key !== 'all');
  return (
    <div className="relative w-full min-w-0 sm:ms-auto sm:w-90">
      <form action={action} role="search" className="relative min-w-0">
        <Search aria-hidden className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-fg-3" />
        <Input
          type="search"
          name="q"
          defaultValue={value}
          aria-label={t('search')}
          placeholder={t('search')}
          className="rounded-full ps-10 max-sm:pe-12"
        />
        {view ? <input type="hidden" name="view" value={view} /> : null}
      </form>
      <Sheet>
        <SheetTrigger
          render={
            <Button
              type="button"
              variant="plain"
              size="icon-sm"
              aria-label={t('views')}
              className="absolute end-1.5 top-1/2 -translate-y-1/2 sm:hidden"
            />
          }
        >
          <SlidersHorizontal aria-hidden />
          {filtered ? <span aria-hidden className="absolute end-1 top-1 size-2 rounded-full bg-brand" /> : null}
        </SheetTrigger>
        <SheetContent side="bottom" title={t('views')}>
          <nav aria-label={t('views')}>
            <ul className="flex flex-col gap-1">
              {views.map((v) => (
                <li key={v.key}>
                  <UiLink
                    href={v.href}
                    aria-current={v.current ? 'page' : undefined}
                    className={
                      'flex min-h-11 items-center gap-3 rounded-md px-3 text-base text-fg no-underline outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring ' +
                      (v.current ? 'bg-surface-2 font-medium' : '')
                    }
                  >
                    {v.tone ? <span aria-hidden className={'size-2 shrink-0 rounded-full ' + v.tone} /> : null}
                    <span className="min-w-0 flex-1">{v.label}</span>
                    <span className="num text-sm text-fg-3">{v.display}</span>
                    {v.current ? <Check aria-hidden className="size-4 text-fg" /> : null}
                  </UiLink>
                </li>
              ))}
            </ul>
          </nav>
        </SheetContent>
      </Sheet>
    </div>
  );
}

const PHONE_FIRST = 4;

export function CouponList({
  locale,
  coupons,
  courses,
  now,
  page,
  pages,
  pageHref,
  filtered,
  clearHref,
  create,
}: {
  locale: Locale;
  coupons: Coupon[];
  courses: Course[];
  now: number;
  page: number;
  pages: number;
  pageHref: string;
  filtered: boolean;
  clearHref: string;
  create: React.ReactNode;
}) {
  const t = useTranslations('coupons');
  const [all, setAll] = useState(false);
  if (!coupons.length)
    return (
      <Panel>
        {filtered ? (
          <EmptyState
            art={art.search}
            title={t('emptyFiltered')}
            action={
              <LinkButton variant="secondary" href={clearHref}>
                {t('clear')}
              </LinkButton>
            }
          />
        ) : (
          <EmptyState art={art.sprout} title={t('empty')} description={t('emptyText')} action={create} />
        )}
      </Panel>
    );
  const titles = new Map(courses.map((c) => [c.id, c.title]));
  const state = (c: Coupon) => {
    if (c.endsAt && Date.parse(c.endsAt) <= now) return <Badge tone="neutral">{t('expired')}</Badge>;
    if (c.maxUses !== null && c.used >= c.maxUses) return <Badge tone="neutral">{t('usedUp')}</Badge>;
    if (c.startsAt && Date.parse(c.startsAt) > now) return <Badge tone="info" dot>{t('scheduled')}</Badge>;
    if (c.endsAt && Date.parse(c.endsAt) - now <= 7 * 86400000)
      return (
        <Badge tone="warning" dot>
          {t('endingSoon')}
        </Badge>
      );
    return (
      <Badge tone="success" dot>
        {t('active')}
      </Badge>
    );
  };
  const ended = (c: Coupon) =>
    (!!c.endsAt && Date.parse(c.endsAt) <= now) || (c.maxUses !== null && c.used >= c.maxUses);
  const day = (value: string) => <LocalTime value={value} locale={locale} time={false} />;
  // The end instant is the start of the day after the coupon's last day.
  const lastDay = (value: string) => day(new Date(Date.parse(value) - 1).toISOString());
  const valid = (c: Coupon) =>
    c.startsAt && c.endsAt ? (
      <span className="whitespace-nowrap">
        <LocalTime value={c.startsAt} locale={locale} time={false} brief /> – {lastDay(c.endsAt)}
      </span>
    ) : c.startsAt ? (
      <span className="whitespace-nowrap">{t.rich('fromDate', { d: () => day(c.startsAt!) })}</span>
    ) : c.endsAt ? (
      <span className="whitespace-nowrap">{t.rich('untilDate', { d: () => lastDay(c.endsAt!) })}</span>
    ) : (
      <span className="text-fg-2">{t('anytime')}</span>
    );
  async function copy(code: string) {
    await navigator.clipboard.writeText(code);
    toast.success(t('copied', { code }));
  }
  const menu = (c: Coupon) => (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="plain" size="icon-sm" aria-label={t('actionsFor', { code: c.code })} />}
      >
        <Ellipsis aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem onClick={() => copy(c.code)}>
          <Copy aria-hidden />
          {t('copy')}
        </DropdownMenuItem>
        <DropdownMenuLinkItem
          render={<UiLink href={'/' + locale + '/admin/orders?coupon=' + encodeURIComponent(c.code)} />}
        >
          <ListFilter aria-hidden />
          {t('orders')}
        </DropdownMenuLinkItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  const join = pageHref.includes('?') ? '&' : '?';
  return (
    <>
      {/* Each coupon as a ticket: the code to copy and the discount on top, then its use and dates under the tear line. */}
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {coupons.map((c, index) => (
          <li key={c.code} className={'min-w-0 ' + (!all && index >= PHONE_FIRST && coupons.length > PHONE_FIRST + 1 ? 'max-sm:hidden' : '')}>
            <section
              aria-labelledby={'coupon-' + c.code}
              className="relative flex h-full flex-col rounded-lg bg-surface shadow-card"
            >
              <div className="flex flex-col gap-1 p-5 pb-4 max-sm:p-4 max-sm:pb-3">
                <div className="flex items-center gap-1">
                  <h2 id={'coupon-' + c.code} className="min-w-0 truncate text-md font-semibold tracking-wide text-fg">
                    <Ltr>{c.code}</Ltr>
                  </h2>
                  <Button variant="plain" size="icon-sm" aria-label={t('copyFor', { code: c.code })} onClick={() => copy(c.code)}>
                    <Copy aria-hidden />
                  </Button>
                  <span className="ms-auto shrink-0">{state(c)}</span>
                </div>
                <span className={'num text-2xl font-bold tracking-tight max-sm:text-xl ' + (ended(c) ? 'text-fg-3' : 'text-brand-text')}>
                  {c.kind === 'percent'
                    ? t('percentOff', { value: c.value })
                    : t('amountOff', { amount: money(locale, c.value, c.currency ?? 'USD') })}
                </span>
                <span className="text-sm break-words text-fg-3">
                  {c.courseId ? (titles.get(c.courseId) ?? '') : t('allCourses')}
                </span>
                {/* On a phone the use and the dates are one line, with the menu at its end. */}
                <div className="mt-1 flex items-center gap-2 border-t border-dashed border-line pt-2 text-sm sm:hidden">
                  <span className="min-w-0 flex-1 text-fg-2">
                    <span className="num">
                      {c.maxUses !== null ? t('usesOfLine', { used: c.used, max: c.maxUses }) : t('usesOnly', { used: c.used })}
                    </span>
                    {' · '}
                    {valid(c)}
                  </span>
                  {menu(c)}
                </div>
              </div>
              <div aria-hidden className="relative mx-5 border-t-2 border-dashed border-line max-sm:hidden">
                <span className="absolute -start-7.5 top-1/2 size-5 -translate-y-1/2 rounded-full bg-canvas" />
                <span className="absolute -end-7.5 top-1/2 size-5 -translate-y-1/2 rounded-full bg-canvas" />
              </div>
              <div className="mt-auto flex items-end gap-4 p-5 pt-4 max-sm:hidden">
                <dl className="grid min-w-0 flex-1 grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-4 gap-y-1 text-sm">
                  <dt className="text-fg-3">{t('uses')}</dt>
                  <dt className="text-fg-3">{t('valid')}</dt>
                  <dd className="flex min-w-0 flex-col gap-1.5">
                    <span className="num font-medium text-fg">
                      {c.maxUses !== null
                        ? t('usesOf', { used: c.used, max: c.maxUses })
                        : t('usesOnly', { used: c.used })}
                    </span>
                    {c.maxUses !== null ? (
                      <Progress
                        value={Math.min(100, Math.round((c.used / c.maxUses) * 100))}
                        aria-label={t('uses') + ': ' + c.code}
                        size="sm"
                      />
                    ) : null}
                    {c.reserved ? <span className="text-fg-3">{t('reserved', { count: c.reserved })}</span> : null}
                  </dd>
                  <dd className="min-w-0 truncate font-medium text-fg">{valid(c)}</dd>
                </dl>
                {menu(c)}
              </div>
            </section>
          </li>
        ))}
      </ul>
      {!all && coupons.length > PHONE_FIRST + 1 ? (
        <Button variant="secondary" className="self-center sm:hidden" onClick={() => setAll(true)}>
          {t('showAll', { count: coupons.length })}
        </Button>
      ) : null}
      {pages > 1 ? (
        <div className="flex justify-center">
          <Pagination page={page} count={pages} hrefFor={(n) => (n > 1 ? pageHref + join + 'page=' + n : pageHref)} />
        </div>
      ) : null}
    </>
  );
}
