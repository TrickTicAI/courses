'use client';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { BellRing, Eye, Handshake, ReceiptText } from 'lucide-react';
import {
  Button,
  Field,
  FieldGrid,
  FieldLabel,
  Fieldset,
  FieldsetLegend,
  InfoTip,
  Input,
  Ltr,
  PageColumns,
  Panel,
  RadioCard,
  RadioGroup,
  Switch,
  Textarea,
  toast,
} from '@platform/ui';
import type { z } from 'zod';
import type { sellingSettings } from '../settings';
import { api } from '../../../platform/http/client';
import { errorCode, errorText, fractionDigits, money, type Locale } from './format';

type Selling = z.infer<typeof sellingSettings>;

/** The selling settings are one record; each part saves its own fields on top of what is saved. */
function useSelling(initial: Selling) {
  const t = useTranslations('billing.selling');
  const errors = useTranslations('billing.errors');
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  async function save(part: string, changes: Partial<Selling>) {
    setBusy(part);
    const json = { ...saved, ...changes };
    try {
      const response = await api(location.origin).api.admin.billing.selling.$put({ json });
      if (!response.ok) return toast.error(errorText(errors, await errorCode(response)));
      setSaved(json);
      toast.success(t('saved'));
      router.refresh();
    } catch {
      toast.error(errors('internal_error'));
    } finally {
      setBusy(null);
    }
  }
  return { saved, save, busy };
}

function Label({ text, info }: { text: string; info?: string }) {
  return (
    <span className="flex min-h-6 items-center gap-1">
      <FieldLabel>{text}</FieldLabel>
      {info ? <InfoTip about={text}>{info}</InfoTip> : null}
    </span>
  );
}

type Seller = Pick<Selling, 'sellerName' | 'sellerAddress' | 'sellerTaxId' | 'rateBps' | 'taxMode' | 'taxBehavior'>;

/**
 * The payments page below the providers: the seller's details and tax beside a live preview of the
 * invoice they print, and the checkout reminders switch under the preview. The details save from
 * their own foot; its button only fills once something changed, so the page has one main button.
 */
export function SellingSettings({
  settings,
  currency,
  sample,
  providers,
}: {
  settings: Selling;
  currency: string;
  /** A course name for the preview's line. */
  sample: string;
  providers: ReactNode;
}) {
  const t = useTranslations('billing.selling');
  const locale = useLocale() as Locale;
  const { saved, save, busy } = useSelling(settings);
  const [mode, setMode] = useState(settings.taxMode);
  const [behavior, setBehavior] = useState(settings.taxBehavior);
  const [recovery, setRecovery] = useState(settings.recoveryEnabled);
  const pick = (from: Selling): Seller => ({
    sellerName: from.sellerName,
    sellerAddress: from.sellerAddress,
    sellerTaxId: from.sellerTaxId,
    rateBps: from.rateBps,
    taxMode: from.taxMode,
    taxBehavior: from.taxBehavior,
  });
  const [draft, setDraft] = useState<Seller>(pick(settings));
  const read = (form: HTMLFormElement): Seller => {
    const data = new FormData(form);
    return {
      taxMode: mode,
      taxBehavior: behavior,
      rateBps: Math.round(Number(data.get('rate')) * 100) || 0,
      sellerName: String(data.get('name') ?? ''),
      sellerAddress: String(data.get('address') ?? ''),
      sellerTaxId: String(data.get('taxId') ?? ''),
    };
  };
  const current = { ...draft, taxMode: mode, taxBehavior: behavior };
  const base = pick(saved);
  const dirty = (Object.keys(base) as (keyof Seller)[]).some((key) => base[key] !== current[key]);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save('seller', read(event.currentTarget));
  }
  // The providers run across the page; the seller's details sit beside the invoice they print.
  return (
    <>
      {providers}
      <PageColumns
        asideLabel={t('previewTitle')}
        aside={
          <>
            <InvoicePreview seller={current} currency={currency} locale={locale} sample={sample} />
            <Panel
              icon={<BellRing aria-hidden />}
              title={t('reminders')}
              info={t('recoveryInfo')}
              action={
                <Switch
                  aria-label={t('recoveryEnabled')}
                  checked={recovery}
                  disabled={busy !== null}
                  onCheckedChange={(next) => {
                    setRecovery(next);
                    void save('recovery', { recoveryEnabled: next });
                  }}
                />
              }
            />
          </>
        }
      >
      <form onSubmit={submit} onChange={(event) => setDraft(read(event.currentTarget))} aria-label={t('seller')}>
        <Panel
          icon={<ReceiptText aria-hidden />}
          title={t('seller')}
          info={t('sellerInfo')}
          footer={
            <Button type="submit" variant={dirty ? 'primary' : 'secondary'} disabled={busy !== null || !dirty} className="max-sm:w-full">
              {t('save')}
            </Button>
          }
        >
          <FieldGrid className="lg:grid-cols-4">
            <Field className="lg:col-span-2">
              <Label text={t('sellerName')} />
              <Input name="name" defaultValue={settings.sellerName} maxLength={180} />
            </Field>
            <Field>
              <Label text={t('sellerTaxId')} />
              <Input name="taxId" defaultValue={settings.sellerTaxId} maxLength={80} dir="ltr" />
            </Field>
            {mode === 'manual' ? (
              <Field>
                <Label text={t('rate')} />
                <Input
                  type="number"
                  name="rate"
                  min={0}
                  max={100}
                  step=".01"
                  required
                  defaultValue={saved.rateBps / 100}
                  className="num w-28"
                />
              </Field>
            ) : (
              <input type="hidden" name="rate" value={saved.rateBps / 100} />
            )}
            <Field className="sm:col-span-2 lg:col-span-4">
              <Label text={t('sellerAddress')} />
              <Textarea name="address" defaultValue={settings.sellerAddress} maxLength={400} rows={2} className="min-h-16" />
            </Field>
            <Fieldset className="gap-2 lg:col-span-2">
              <FieldsetLegend className="text-sm font-medium">{t('taxMode')}</FieldsetLegend>
              <RadioGroup aria-label={t('taxMode')} value={mode} onValueChange={(v) => setMode(v as typeof mode)} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2">
                {(['manual', 'stripe'] as const).map((v) => (
                  <RadioCard key={v} value={v} aria-label={t(v)} title={t(v)} className="p-3" />
                ))}
              </RadioGroup>
            </Fieldset>
            <Fieldset className="gap-2 lg:col-span-2">
              <FieldsetLegend className="text-sm font-medium">{t('behavior')}</FieldsetLegend>
              <RadioGroup aria-label={t('behavior')} value={behavior} onValueChange={(v) => setBehavior(v as typeof behavior)} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2">
                {(['inclusive', 'exclusive'] as const).map((v) => (
                  <RadioCard key={v} value={v} aria-label={t(v)} title={t(v)} className="p-3" />
                ))}
              </RadioGroup>
            </Fieldset>
          </FieldGrid>
        </Panel>
      </form>
      </PageColumns>
    </>
  );
}

/** The invoice the details print, drawn as a sheet of paper with one sample line and its tax. */
function InvoicePreview({ seller, currency, locale, sample }: { seller: Seller; currency: string; locale: Locale; sample: string }) {
  const t = useTranslations('billing.selling');
  const price = 100 * 10 ** fractionDigits(currency);
  const rate = seller.rateBps / 10000;
  const manual = seller.taxMode === 'manual';
  const inclusive = seller.taxBehavior === 'inclusive';
  const tax = !manual || !rate ? 0 : Math.round(inclusive ? price - price / (1 + rate) : price * rate);
  const total = inclusive || !manual ? price : price + tax;
  const net = inclusive ? total - tax : price;
  const amount = (minor: number) => money(locale, minor, currency);
  return (
    <Panel icon={<Eye aria-hidden />} title={t('previewTitle')}>
      <div className="flex flex-col gap-4 rounded-md bg-canvas p-4 text-sm ring-1 ring-line">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className={'truncate text-base font-semibold ' + (seller.sellerName ? 'text-fg' : 'text-fg-3')}>
              {seller.sellerName || t('previewName')}
            </span>
            {seller.sellerAddress ? <span className="whitespace-pre-line text-fg-2">{seller.sellerAddress}</span> : null}
            {seller.sellerTaxId ? (
              <span className="text-fg-2">
                {t('sellerTaxId')}: <Ltr>{seller.sellerTaxId}</Ltr>
              </span>
            ) : null}
          </div>
          <span className="shrink-0 rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-on-brand-soft">
            {t('previewInvoice')}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-3 border-t border-line pt-3 text-fg-2">
          <span>{t('previewBillTo')}</span>
          <span className="min-w-0 truncate text-fg">{t('previewLearner')}</span>
        </div>
        <dl className="flex flex-col gap-1.5 border-t border-line pt-3">
          <div className="flex items-baseline justify-between gap-3">
            <dt dir="auto" className="min-w-0 truncate text-fg">{sample}</dt>
            <dd className="num text-fg">{amount(net)}</dd>
          </div>
          {manual ? (
            <div className="flex items-baseline justify-between gap-3 text-fg-2">
              <dt>{t('previewTax', { rate: seller.rateBps / 100 })}</dt>
              <dd className="num">{amount(tax)}</dd>
            </div>
          ) : (
            <div className="text-fg-3">{t('previewStripe')}</div>
          )}
          <div className="mt-1 flex items-baseline justify-between gap-3 border-t border-line pt-2.5 font-semibold text-fg">
            <dt>{t('previewTotal')}</dt>
            <dd className="num text-base">{amount(total)}</dd>
          </div>
        </dl>
      </div>
      <p className="text-sm text-fg-3">{t('previewNote')}</p>
    </Panel>
  );
}

/** One term of the programme: its label (and ⓘ) at the start, its short field at the end, on one line. */
function TermRow({ label, info, children }: { label: string; info?: string; children: ReactNode }) {
  return (
    <Field className="flex-row items-center justify-between gap-4 py-3">
      <span className="flex min-w-0 items-center gap-1">
        <FieldLabel>{label}</FieldLabel>
        {info ? <InfoTip about={label}>{info}</InfoTip> : null}
      </span>
      {children}
    </Field>
  );
}

/**
 * The affiliate programme: how it is doing (children: its figures), then its terms, each on its own
 * line with the field at the end (on or off, how long a referral counts, the commission).
 */
export function AffiliateProgramme({ settings, children }: { settings: Selling; children?: ReactNode }) {
  const t = useTranslations('billing.selling');
  const { save, busy } = useSelling(settings);
  const [enabled, setEnabled] = useState(settings.affiliateEnabled);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void save('affiliates', {
      affiliateEnabled: enabled,
      affiliateDays: Number(data.get('days')),
      commissionBps: Math.round(Number(data.get('commission')) * 100),
    });
  }
  return (
    <form onSubmit={submit} aria-label={t('programme')} className="flex flex-1 flex-col">
      <Panel
        icon={<Handshake aria-hidden />}
        title={t('programme')}
        className="flex-1"
        footer={
          <Button type="submit" variant="primary" disabled={busy !== null} className="max-sm:w-full">
            {t('saveTerms')}
          </Button>
        }
      >
        {children}
        <div className="flex flex-col divide-y divide-line border-y border-line">
          <TermRow label={t('affiliateEnabled')}>
            <Switch checked={enabled} onCheckedChange={setEnabled} />
          </TermRow>
          <TermRow label={t('window')} info={t('windowInfo')}>
            <Input type="number" name="days" min={1} max={365} required defaultValue={settings.affiliateDays} className="num w-20 shrink-0" />
          </TermRow>
          <TermRow label={t('commission')}>
            <Input
              type="number"
              name="commission"
              min={0}
              max={100}
              step=".01"
              required
              defaultValue={settings.commissionBps / 100}
              className="num w-20 shrink-0"
            />
          </TermRow>
        </div>
      </Panel>
    </form>
  );
}
