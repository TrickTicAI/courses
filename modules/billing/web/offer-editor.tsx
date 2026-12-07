'use client';
import { useState, type FormEvent, type ReactElement, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogBody,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
  Field,
  FieldLabel,
  Fieldset,
  FieldsetLegend,
  Form,
  Input,
  RadioGroup,
  RadioCard,
  Alert,
  Switch,
} from '@platform/ui';
import { api } from '../../../platform/http/client';
import { errorCode, errorText } from './format';
type Kind = 'bundle' | 'membership' | 'instalment';

export function OfferEditor({
  courses,
  currency,
  start = 'bundle',
  trigger,
  children,
}: {
  courses: { courseId: string; title: string }[];
  currency: string;
  /** The kind of plan the window opens on. */
  start?: Kind;
  /** Its own opening control (a row in the kinds card) instead of the main New plan button. */
  trigger?: ReactElement;
  children?: ReactNode;
}) {
  const t = useTranslations('billing.selling'),
    o = useTranslations('billing.offersAdmin'),
    errors = useTranslations('billing.errors');
  const router = useRouter();
  const [open, setOpen] = useState(false),
    [kind, setKind] = useState<Kind>(start);
  const [all, setAll] = useState(false),
    [interval, setInterval] = useState<'month' | 'year'>('month');
  const [error, setError] = useState(''),
    [saving, setSaving] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const allCourses = kind === 'membership' && all;
    const payload = {
      kind,
      title: String(data.get('title')),
      amount: String(data.get('amount')),
      currency: String(data.get('currency')).toUpperCase(),
      interval: kind === 'membership' ? interval : undefined,
      instalments: kind === 'instalment' ? Number(data.get('count')) : undefined,
      allCourses,
      courseIds: allCourses ? [] : data.getAll('courseId').map(String),
    };
    setSaving(true);
    setError('');
    try {
      const res = await api(location.origin).api.admin.billing.offers.$post({ json: payload });
      if (!res.ok) {
        const code = await errorCode(res);
        return setError(code === 'invalid_input' ? t('error') : errorText(errors, code));
      }
      setOpen(false);
      router.refresh();
    } catch {
      setError(errors('internal_error'));
    } finally {
      setSaving(false);
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setKind(start);
      }}
    >
      <DialogTrigger render={trigger ?? <Button variant="primary" />}>
        {children ?? t('new')}
      </DialogTrigger>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{t('new')}</DialogTitle>
        </DialogHeader>
        <Form onSubmit={save} className="gap-5">
          <DialogBody className="gap-5">
            <Field>
              <FieldLabel>{t('name')}</FieldLabel>
              <Input name="title" required maxLength={180} />
            </Field>
            <Fieldset className="gap-2">
              <FieldsetLegend className="text-sm font-medium">{t('kind')}</FieldsetLegend>
              <RadioGroup
                aria-label={t('kind')}
                value={kind}
                onValueChange={(v) => setKind(v as typeof kind)}
                className="grid gap-2 sm:grid-cols-3"
              >
                {(['bundle', 'membership', 'instalment'] as const).map((k) => (
                  <RadioCard key={k} value={k} aria-label={t(k)} title={t(k)} description={o(k + 'Line')} className="p-3" />
                ))}
              </RadioGroup>
            </Fieldset>
            <div className="flex flex-wrap items-end gap-4">
              <Field className="w-36">
                <FieldLabel>{t('portion')}</FieldLabel>
                <Input name="amount" required inputMode="decimal" dir="ltr" className="num" />
              </Field>
              <Field className="w-24">
                <FieldLabel>{t('currency')}</FieldLabel>
                <Input name="currency" required minLength={3} maxLength={3} defaultValue={currency} dir="ltr" className="uppercase" />
              </Field>
              {kind === 'instalment' && (
                <Field className="w-32">
                  <FieldLabel>{t('instalments')}</FieldLabel>
                  <Input type="number" name="count" required min={2} max={60} className="num" />
                </Field>
              )}
              {kind === 'membership' && (
                <Fieldset className="gap-1.5">
                  <FieldsetLegend className="text-sm font-medium">{t('cycle')}</FieldsetLegend>
                  <RadioGroup
                    aria-label={t('cycle')}
                    value={interval}
                    onValueChange={(v) => setInterval(v as typeof interval)}
                    className="flex gap-2"
                  >
                    {(['month', 'year'] as const).map((i) => (
                      <RadioCard key={i} value={i} aria-label={t(i)} title={t(i)} className="px-3 py-2" />
                    ))}
                  </RadioGroup>
                </Fieldset>
              )}
            </div>
            {kind === 'membership' && (
              <Field className="flex-row items-center justify-between gap-4">
                <FieldLabel>{t('all')}</FieldLabel>
                <Switch checked={all} onCheckedChange={setAll} />
              </Field>
            )}
            {!(kind === 'membership' && all) && (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-sm font-medium text-fg">{t('courses')}</legend>
                {courses.length ? (
                  <div className="grid max-h-56 gap-1 overflow-y-auto rounded-md border border-line p-1 sm:grid-cols-2">
                    {courses.map((c) => (
                      <label
                        className="flex cursor-pointer items-center gap-2.5 rounded-sm px-2.5 py-2 text-sm text-fg hover:bg-surface-2"
                        key={c.courseId}
                      >
                        <Checkbox name="courseId" value={c.courseId} />
                        <span className="min-w-0 truncate">{c.title}</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-fg-3">{o('noCourses')}</p>
                )}
              </fieldset>
            )}
            {error && <Alert tone="danger" title={error} />}
          </DialogBody>
          <DialogFooter>
            <Button type="submit" variant="primary" size="lg" disabled={saving}>
              {t('create')}
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
