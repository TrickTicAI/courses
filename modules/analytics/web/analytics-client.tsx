'use client';

import { useEffect, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  Button,
  Field,
  FieldLabel,
  Input,
  LinkButton,
  Progress,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetTrigger,
  ViewTabs,
} from '@platform/ui';
import { money, type Locale } from './format';

const ALL = 'all';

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

/** The period presets as tabs in the page's title line. */
export function PeriodTabs({
  locale,
  days,
  courseId,
  groupId,
}: {
  locale: Locale;
  days?: number;
  courseId?: string;
  groupId?: string;
}) {
  const t = useTranslations('analytics');
  const preset = (n: number) =>
    '/' + locale + '/admin/analytics?days=' + n + (courseId ? '&courseId=' + courseId : '') + (groupId ? '&groupId=' + groupId : '');
  return (
    <ViewTabs
      label={t('period')}
      items={[7, 30, 90].map((n) => ({ label: t(('last' + n) as 'last7'), href: preset(n), current: days === n }))}
    />
  );
}

/** Dates, course and group in a sheet that opens from one filter button. A plain GET form. */
export function AnalyticsFilters({
  locale,
  days,
  from,
  to,
  courseId,
  courses,
  groups,
  groupId,
}: {
  locale: Locale;
  days?: number;
  from?: string;
  to?: string;
  courseId?: string;
  courses: { id: string; title: string }[];
  groups: { id: string; name: string }[];
  groupId?: string;
}) {
  const t = useTranslations('analytics');
  const tg = useTranslations('learning');
  const wide = useWide();
  const [group, setGroup] = useState(groupId ?? ALL);
  const groupItems = [{ value: ALL, label: tg('all') }, ...groups.map((g) => ({ value: g.id, label: g.name }))];
  const [course, setCourse] = useState(courseId ?? ALL);
  const action = '/' + locale + '/admin/analytics';
  const items = [{ label: t('allCourses'), value: ALL }, ...courses.map((c) => ({ label: c.title, value: c.id }))];
  const active = [from, to, courseId, groupId].filter(Boolean).length;
  return (
    <Sheet>
      <SheetTrigger render={<Button variant="secondary" />}>
        <SlidersHorizontal aria-hidden />
        {t('filters')}
        {active ? <span className="num text-fg-3">{active}</span> : null}
      </SheetTrigger>
      <SheetContent side={wide ? 'end' : 'bottom'} title={t('filtersTitle')}>
        <form action={action} className="flex flex-col gap-5">
          {group !== ALL ? <input type="hidden" name="groupId" value={group} /> : null}
          {course !== ALL ? <input type="hidden" name="courseId" value={course} /> : null}
          {!from && !to && days ? <input type="hidden" name="days" value={days} /> : null}
          <div className="grid grid-cols-2 gap-4">
            <Field>
              <FieldLabel>{t('from')}</FieldLabel>
              <Input type="date" name="from" defaultValue={from} />
            </Field>
            <Field>
              <FieldLabel>{t('to')}</FieldLabel>
              <Input type="date" name="to" defaultValue={to} />
            </Field>
          </div>
          <Field>
            <FieldLabel>{t('course')}</FieldLabel>
            <Select value={course} onValueChange={(v) => setCourse(String(v))} items={items}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {items.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {groups.length ? (
            <Field>
              <FieldLabel>{tg('group')}</FieldLabel>
              <Select value={group} onValueChange={(v) => setGroup(String(v))} items={groupItems}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {groupItems.map((g) => (
                    <SelectItem key={g.value} value={g.value}>
                      {g.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          ) : null}
          <div className="flex flex-col gap-2">
            <Button type="submit" variant="primary" size="lg" block>
              {t('apply')}
            </Button>
            {active ? (
              <LinkButton variant="plain" block href={action}>
                {t('clear')}
              </LinkButton>
            ) : null}
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}

type Point = { day: string; amountMinor: number };

/** Daily retained revenue in one currency: thin brand bars, a hover tooltip and a table for screen readers. */
export function RevenueChart({
  locale,
  currency,
  title,
  points,
}: {
  locale: Locale;
  currency: string;
  title: string;
  points: Point[];
}) {
  const t = useTranslations('analytics');
  const dayLabel = (day: string) =>
    new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
      new Date(day + 'T00:00:00Z'),
    );
  const compact = (minor: number) => {
    const digits =
      new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
        .maximumFractionDigits ?? 2;
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(minor / 10 ** digits);
  };
  const rtl = locale === 'he';
  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="sr-only">{title}</figcaption>
      <div aria-hidden className="h-64 w-full text-xs text-fg-3">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 8 }} barCategoryGap={2}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis
              dataKey="day"
              reversed={rtl}
              tickFormatter={dayLabel}
              tickLine={false}
              axisLine={{ stroke: 'var(--line-strong)' }}
              tick={{ fill: 'var(--fg-3)' }}
              minTickGap={24}
            />
            <YAxis
              orientation={rtl ? 'right' : 'left'}
              tickFormatter={compact}
              tickLine={false}
              axisLine={false}
              tick={{ fill: 'var(--fg-3)' }}
              width={64}
              allowDecimals={false}
            />
            <Tooltip
              cursor={{ fill: 'var(--surface-2)' }}
              content={({ active, payload }) => {
                const point = active ? (payload?.[0]?.payload as Point | undefined) : undefined;
                if (!point) return null;
                return (
                  <div className="rounded-md border border-line bg-surface px-3 py-2 text-sm shadow-float">
                    <p className="text-fg-3">{dayLabel(point.day)}</p>
                    <p className="num font-medium text-fg">{money(locale, point.amountMinor, currency)}</p>
                  </div>
                );
              }}
            />
            <Bar dataKey="amountMinor" fill="var(--brand)" radius={[4, 4, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">{t('day')}</th>
            <th scope="col">{t('amount')}</th>
          </tr>
        </thead>
        <tbody>
          {points
            .filter((p) => p.amountMinor)
            .map((p) => (
              <tr key={p.day}>
                <td>{dayLabel(p.day)}</td>
                <td>{money(locale, p.amountMinor, currency)}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </figure>
  );
}

/**
 * A ranking: each item's name and value on one line, a bar on a visible track under them. A long
 * ranking shows its first few with a "Show all" under them.
 */
export function Bars({
  label,
  items,
  limit,
}: {
  label: string;
  items: { key: string; label: string; value: string; detail?: string; share: number; tone?: 'brand' | 'success' | 'warning' }[];
  limit?: number;
}) {
  const t = useTranslations('analytics');
  const [all, setAll] = useState(false);
  const cut = limit !== undefined && items.length > limit + 1 && !all;
  const shown = cut ? items.slice(0, limit) : items;
  return (
    <div className="flex flex-col gap-3">
      <ul aria-label={label} className="flex flex-col gap-4">
        {shown.map((item) => (
          <li key={item.key} className="flex flex-col gap-1.5">
            <div className="flex items-baseline gap-3">
              <span className="min-w-0 flex-1 text-base break-words text-fg">
                <bdi>{item.label}</bdi>
                {item.detail ? <span className="text-sm text-fg-3"> · {item.detail}</span> : null}
              </span>
              <span className="num shrink-0 text-base font-semibold text-fg">{item.value}</span>
            </div>
            <Progress
              value={Math.max(item.share > 0 ? 2 : 0, Math.round(Math.min(1, item.share) * 100))}
              aria-label={item.label}
              tone={item.tone ?? 'brand'}
            />
          </li>
        ))}
      </ul>
      {cut ? (
        <Button variant="plain" size="sm" className="self-start" onClick={() => setAll(true)}>
          {t('showAll', { count: items.length })}
        </Button>
      ) : null}
    </div>
  );
}
