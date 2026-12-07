'use client';

import { localeCodes, reviewable } from '../../../platform/i18n/locales';
import { useId, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Check, ExternalLink, Globe, Send, Unplug } from 'lucide-react';
import {
  Alert,
  BrandStyle,
  Button,
  Checkbox,
  Field,
  FieldError,
  FieldGrid,
  FieldInline,
  FieldLabel,
  Form,
  InfoTip,
  Input,
  LinkButton,
  Ltr,
  Panel,
  Progress,
  RadioCard,
  RadioGroup,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  UiLink,
  art,
  buttonVariants,
  cn,
  toast,
} from '@platform/ui';
import { api } from '../../../platform/http/client';
import { call, origin, type ApiFailure } from '../../../platform/http/browser';
import { CopyValue, Label, SaveActions, SettingsFailure, StatusBadge, SwitchLine, useSave, type Locale, type SectionProps } from './shared';
import { ProviderMark } from './marks';
import { BrowserWindow, CompactPreviews, PreviewCover, PreviewPane, SchoolMark, SettingsColumns, useCompactPreview, usePreviewCourses, usePreviewSchool } from './preview';

/**
 * A part of the settings page is a Panel with its save bar in the footer; in the wizard, whose step
 * is already a white sheet, the same fields stand on their own (never a box in a box) and the
 * wizard's own footer submits them.
 */
function Frame({
  props,
  art: picture,
  title,
  info,
  action,
  footer,
  children,
}: {
  props: SectionProps;
  art: string;
  title: string;
  info?: React.ReactNode;
  action?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  if (props.formId)
    return (
      <div className="flex flex-col gap-5">
        {action ? <div className="flex flex-wrap items-center gap-3">{action}</div> : null}
        {children}
      </div>
    );
  return (
    <Panel art={picture} title={title} info={info} action={action} footer={footer} className="flex-1">
      {children}
    </Panel>
  );
}

/** The wizard's step with its live preview beside it on a wide screen, under it on a smaller one. */
export function WizardColumns({ preview, children }: { preview: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid items-stretch gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="min-w-0">{children}</div>
      <CompactPreviews>{preview}</CompactPreviews>
    </div>
  );
}

/* ---------- Look: name, logo and colour ---------- */

// design-tokens-ignore: brand colour presets the owner can pick, stored as data
const SWATCHES = ['#0f7b6c', '#2563eb', '#c2410c', '#be185d', '#6d28d9', '#ca8a04', '#111827'];
const HEX = /^#[0-9a-fA-F]{6}$/;

export interface Branding {
  name: string;
  logo: string | null;
  favicon: string | null;
  brandColor: string;
}

const webAddress = (value: string) => (/^https?:\/\/\S+$/i.test(value.trim()) ? value.trim() : null);

/**
 * The school's home page as a visitor finds it, in the chosen colour: the tab, the header, the
 * welcome band and the first two courses with their own covers (two sample courses in a new school).
 */
export function LookPreview({ name, logo, favicon, color }: { name: string; logo: string | null; favicon: string | null; color: string }) {
  const t = useTranslations('settings.branding');
  const school = { name, logo, favicon, brandColor: HEX.test(color) ? color : SWATCHES[0]! };
  const courses = usePreviewCourses(2);
  return (
    <BrowserWindow school={school}>
      <div className="flex items-center gap-2.5 border-b border-line bg-surface px-4 py-3">
        <SchoolMark src={logo} name={name} className="size-7" />
        <span dir="auto" className="min-w-0 truncate text-sm font-semibold text-fg">{name}</span>
        <span className="ms-auto text-xs font-medium text-brand-text underline underline-offset-4">{t('previewNav')}</span>
      </div>
      <div className="flex flex-col items-start gap-2 bg-brand-soft/60 px-5 py-6">
        <span dir="auto" className="text-lg font-semibold text-fg">{name}</span>
        <span className="text-sm text-fg-2">{t('previewTagline')}</span>
        <span className={cn(buttonVariants({ variant: 'primary', size: 'sm' }), 'mt-2 pointer-coarse:min-h-0')}>{t('previewBrowse')}</span>
      </div>
      <div className="grid grid-cols-2 gap-3 p-4">
        {courses.map((course, i) => (
          <div key={course.title + i} className="flex min-w-0 flex-col gap-2.5 overflow-hidden rounded-md bg-surface pb-3 shadow-card">
            <PreviewCover course={course} className="aspect-[2/1] rounded-none" />
            <span dir="auto" className="line-clamp-2 px-3 text-sm font-semibold text-fg">{course.title}</span>
            {i === 0 ? (
              <span className="flex items-center gap-2 px-3">
                <Progress value={62} aria-label={t('previewProgress')} className="flex-1" />
                <span className="num text-xs text-fg-3">{t('previewDone', { percent: 62 })}</span>
              </span>
            ) : (
              <span className="px-3 text-xs font-medium text-brand-text underline underline-offset-4">{t('previewLink')}</span>
            )}
          </div>
        ))}
      </div>
    </BrowserWindow>
  );
}

export function BrandingSection({ initial, ...props }: SectionProps & { initial: Branding }) {
  const t = useTranslations('settings.branding');
  const school = useTranslations('setup.steps.school');
  const locale = useLocale();
  const { save, pending, failure } = useSave(props);
  const [name, setName] = useState(initial.name);
  const [color, setColor] = useState(initial.brandColor);
  const [hex, setHex] = useState(initial.brandColor);
  const [logo, setLogo] = useState(initial.logo ?? '');
  const [favicon, setFavicon] = useState(initial.favicon ?? '');
  const wizard = Boolean(props.formId);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await save({
      section: 'branding',
      value: { name: name.trim(), logo: logo.trim() || null, favicon: favicon.trim() || null, brandColor: color },
    });
  }
  const fields = (
    <FieldGrid>
      <Field className="sm:col-span-2">
        <Label info={t('nameInfo')}>{t('name')}</Label>
        <Input name="name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
        <FieldError match="valueMissing">{t('nameMissing')}</FieldError>
      </Field>
      <Field>
        <Label info={t('logoText')} optional={t('optional')}>{t('logo')}</Label>
        <Input name="logo" type="url" dir="ltr" className="text-start" value={logo} onChange={(e) => setLogo(e.target.value)} placeholder="https://" />
        <FieldError match="typeMismatch">{t('urlInvalid')}</FieldError>
      </Field>
      <Field>
        <Label info={t('faviconText')} optional={t('optional')}>{t('favicon')}</Label>
        <Input name="favicon" type="url" dir="ltr" className="text-start" value={favicon} onChange={(e) => setFavicon(e.target.value)} placeholder="https://" />
        <FieldError match="typeMismatch">{t('urlInvalid')}</FieldError>
      </Field>
      <ColourPicker color={color} hex={hex} setColor={setColor} setHex={setHex} />
      <MarkPlaces name={name} logo={webAddress(logo)} favicon={webAddress(favicon)} color={HEX.test(color) ? color : SWATCHES[0]!} />
    </FieldGrid>
  );
  const preview = <LookPreview name={name} logo={webAddress(logo)} favicon={webAddress(favicon)} color={color} />;
  return (
    <Form method="post" id={props.formId} onSubmit={submit}>
      {wizard ? (
        <WizardColumns preview={<PreviewPane label={school('previewCaption')}>{preview}</PreviewPane>}>
          <div className="flex flex-col gap-5">
            {fields}
            <SettingsFailure failure={failure} />
          </div>
        </WizardColumns>
      ) : (
        <SettingsColumns preview={<PreviewPane label={t('preview')} href={'/' + locale}>{preview}</PreviewPane>}>
          <Frame props={props} art={art.branding} title={t('title')} info={t('info')} footer={<SaveActions pending={pending} />}>
            {fields}
            <SettingsFailure failure={failure} />
          </Frame>
        </SettingsColumns>
      )}
    </Form>
  );
}

/** The logo and tab icon at the sizes they appear in: the site's header, the browser tab and an email. */
function MarkPlaces({ name, logo, favicon, color }: { name: string; logo: string | null; favicon: string | null; color: string }) {
  const t = useTranslations('settings.branding');
  const scope = 'marks-' + useId().replace(/[^\w-]/g, '');
  const places = [
    { key: 'header', mark: <SchoolMark src={logo} name={name} className="size-8" /> },
    { key: 'tab', mark: <SchoolMark src={favicon} name={name} className="size-4" /> },
    { key: 'email', mark: <SchoolMark src={logo} name={name} className="size-6" /> },
  ] as const;
  return (
    <div id={scope} role="group" aria-label={t('places')} className="flex flex-col gap-2 border-t border-line pt-4 sm:col-span-2">
      <BrandStyle color={color} scope={'#' + scope} />
      <span className="text-sm font-medium text-fg">{t('places')}</span>
      <ul className="grid grid-cols-3 gap-2.5">
        {places.map((place) => (
          <li key={place.key} className="flex min-w-0 flex-col items-center gap-2 rounded-md bg-surface-2 px-2 py-3 text-center">
            <span aria-hidden className="flex h-8 max-w-full items-center gap-1.5">
              {place.mark}
              {place.key === 'tab' ? (
                <span dir="auto" className="min-w-0 truncate text-xs text-fg">
                  {name}
                </span>
              ) : null}
            </span>
            <span className="text-xs text-fg-3">{t(`place.${place.key}`)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ColourPicker({
  color,
  hex,
  setColor,
  setHex,
}: {
  color: string;
  hex: string;
  setColor: (c: string) => void;
  setHex: (c: string) => void;
}) {
  const t = useTranslations('settings.branding');
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-2 sm:col-span-2">
      <span className="flex min-h-6 items-center gap-1">
        <span id={id} className="text-sm font-medium text-fg">
          {t('colour')}
        </span>
        <InfoTip about={t('colour')}>{t('colourText')}</InfoTip>
      </span>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="flex flex-wrap gap-2.5">
          {SWATCHES.map((swatch) => (
            // Every swatch has a 3:1 edge on both themes (navy on a dark card, amber on white);
            // the picked one adds an ink ring and a tick.
            <button
              key={swatch}
              type="button"
              aria-label={swatch}
              aria-pressed={color.toLowerCase() === swatch}
              onClick={() => {
                setColor(swatch);
                setHex(swatch);
              }}
              className="grid size-9 place-items-center rounded-full border border-line-field text-on-media ring-offset-2 ring-offset-surface outline-none aria-pressed:ring-2 aria-pressed:ring-fg focus-visible:ring-2 focus-visible:ring-ring"
              // design-tokens-ignore: the swatch shows the colour it picks
              style={{ background: swatch }}
            >
              {color.toLowerCase() === swatch ? <Check aria-hidden strokeWidth={3} className="size-4" /> : null}
            </button>
          ))}
        </div>
        <Field className="flex-row items-center gap-2">
          <FieldLabel className="font-normal text-fg-2">{t('hex')}</FieldLabel>
          <Input
            dir="ltr"
            value={hex}
            maxLength={7}
            aria-invalid={!HEX.test(hex)}
            className="num w-28 text-start"
            onChange={(e) => {
              setHex(e.target.value);
              if (HEX.test(e.target.value)) setColor(e.target.value);
            }}
          />
        </Field>
      </div>
      {!HEX.test(hex) ? <p className="text-sm text-danger">{t('hexInvalid')}</p> : null}
    </div>
  );
}

/* ---------- Languages and currency ---------- */

const CURRENCIES = ['USD', 'EUR', 'ILS', 'GBP', 'CAD', 'AUD', 'CHF', 'JPY', 'INR', 'BRL'];

export interface Region {
  languages: Locale[];
  defaultLanguage: Locale;
  currency: string;
}

/** The site's header with its language menu open, and a course's price, as visitors will see them. */
function RegionPreview({ languages, fallback, currency }: { languages: Locale[]; fallback: Locale; currency: string }) {
  const t = useTranslations('settings.region');
  const tl = useTranslations('accounts.languages');
  const school = usePreviewSchool();
  const compact = useCompactPreview();
  const [course] = usePreviewCourses(1);
  let price = '';
  try {
    price = new Intl.NumberFormat(fallback, { style: 'currency', currency, maximumFractionDigits: 0 }).format(49);
  } catch {
    price = currency + ' 49';
  }
  return (
    <BrowserWindow path={'/' + fallback}>
      <div className="flex items-center gap-2.5 border-b border-line bg-surface px-4 py-3">
        <SchoolMark src={school.logo} name={school.name} className="size-7" />
        <span dir="auto" className="min-w-0 truncate text-sm font-semibold text-fg">{school.name}</span>
        <span className="ms-auto flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-fg ring-1 ring-line">
          <Globe aria-hidden className="size-3.5" />
          <span className="uppercase">{fallback}</span>
        </span>
      </div>
      <div className="flex flex-col gap-4 p-4">
        <div className="ms-auto flex w-full max-w-64 flex-col gap-0.5 rounded-md bg-surface p-1.5 shadow-float ring-1 ring-line">
          {compact ? null : <span className="px-2 pt-1 pb-1.5 text-xs font-medium text-fg-3">{t('previewMenu')}</span>}
          {[fallback, ...languages.filter((l) => l !== fallback)].map((language) => (
            <span key={language} className={cn('flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm text-fg', language === fallback && 'bg-surface-2 font-medium')}>
              <span dir="auto" className="min-w-0 flex-1 truncate">{tl(language)}</span>
              {language === fallback ? <span className="shrink-0 text-xs text-fg-3">{t('previewMain')}</span> : null}
            </span>
          ))}
        </div>
        <div className="flex items-center gap-3 rounded-md bg-surface p-3 shadow-card">
          <PreviewCover course={course!} className="w-24 shrink-0" />
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span dir="auto" className="line-clamp-2 text-sm font-semibold text-fg">{course!.title}</span>
            <span className="text-xs text-fg-3">{t('previewPrice')}</span>
          </span>
          <Ltr className="num shrink-0 text-md font-semibold text-fg">{price}</Ltr>
        </div>
      </div>
    </BrowserWindow>
  );
}

export function RegionSection({ initial, ...props }: SectionProps & { initial: Region }) {
  const t = useTranslations('settings.region');
  const region = useTranslations('setup.steps.region');
  const tl = useTranslations('accounts.languages');
  const { save, pending, failure } = useSave(props);
  const [languages, setLanguages] = useState<Locale[]>(initial.languages);
  const [fallback, setFallback] = useState<Locale>(initial.defaultLanguage);
  const [currency, setCurrency] = useState(initial.currency);
  const wizard = Boolean(props.formId);
  const currencies = CURRENCIES.includes(initial.currency) ? CURRENCIES : [initial.currency, ...CURRENCIES];
  const toggle = (language: Locale, on: boolean) => {
    const next = on ? [...new Set([...languages, language])] : languages.filter((l) => l !== language);
    if (!next.length) return;
    setLanguages(next);
    if (!next.includes(fallback)) setFallback(next[0]!);
  };
  const legend = useId();
  const community = useId();
  function languageChoice(language: Locale) {
    return (
      <FieldInline
        key={language}
        className="min-h-10 items-center rounded-md border border-line bg-surface px-3 py-2 has-data-checked:border-brand has-data-checked:bg-brand-soft/40"
      >
        <Checkbox
          checked={languages.includes(language)}
          onCheckedChange={(on) => toggle(language, on)}
          disabled={languages.length === 1 && languages.includes(language)}
        />
        <FieldLabel className="whitespace-nowrap">{tl(language)}</FieldLabel>
      </FieldInline>
    );
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await save({ section: 'region', value: { languages, defaultLanguage: fallback, currency } });
  }
  const fields = (
    <FieldGrid>
      <Field>
        <Label info={t('defaultText')}>{t('default')}</Label>
        <Select value={fallback} onValueChange={(v) => setFallback(v as Locale)} items={languages.map((l) => ({ value: l, label: tl(l) }))}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {languages.map((l) => (
              <SelectItem key={l} value={l}>
                {tl(l)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field>
        <Label info={t('currencyText')}>{t('currencyLabel')}</Label>
        <Select value={currency} onValueChange={(v) => setCurrency(String(v))} items={currencies.map((c) => ({ value: c, label: c }))}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {currencies.map((c) => (
              <SelectItem key={c} value={c}>
                <Ltr>{c}</Ltr>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <div role="group" aria-labelledby={legend} className="flex flex-col gap-3 sm:col-span-2">
        <span className="flex min-h-6 items-center gap-1">
          <span id={legend} className="text-sm font-medium text-fg">
            {t('enabled')}
          </span>
          <InfoTip about={t('enabled')}>{t('languagesText')}</InfoTip>
        </span>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-2.5">
          {localeCodes.filter((language) => !reviewable.includes(language)).map(languageChoice)}
        </div>
        <div role="group" aria-labelledby={community} className="flex flex-col gap-2.5 border-t border-line pt-3">
          <span className="flex items-center gap-1">
            <span id={community} className="text-xs font-medium text-fg-2">
              {region('communityLanguages')}
            </span>
            <InfoTip about={region('communityLanguages')}>{t('communityText')}</InfoTip>
          </span>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-2.5">
            {localeCodes.filter((language) => reviewable.includes(language)).map(languageChoice)}
          </div>
        </div>
      </div>
    </FieldGrid>
  );
  const preview = <RegionPreview languages={languages} fallback={fallback} currency={currency} />;
  return (
    <Form method="post" id={props.formId} onSubmit={submit}>
      {wizard ? (
        <WizardColumns preview={<PreviewPane label={t('previewCaption')}>{preview}</PreviewPane>}>
          <div className="flex flex-col gap-5">
            {fields}
            <SettingsFailure failure={failure} />
          </div>
        </WizardColumns>
      ) : (
        <SettingsColumns preview={<PreviewPane label={t('previewCaption')} href={'/' + fallback}>{preview}</PreviewPane>}>
          <Frame props={props} art={art.globe} title={t('title')} info={t('info')} footer={<SaveActions pending={pending} />}>
            {fields}
            <SettingsFailure failure={failure} />
          </Frame>
        </SettingsColumns>
      )}
    </Form>
  );
}

/* ---------- Sign-up policy ---------- */

export interface Signup {
  mode: 'open' | 'invitation' | 'buyers';
  confirmEmail: boolean;
}

export function SignupSection({
  initial,
  mail,
  emailHref,
  ...props
}: SectionProps & { initial: Signup; mail: boolean; emailHref?: string }) {
  const t = useTranslations('settings.signup');
  const locale = useLocale();
  const { save, pending, failure } = useSave(props);
  const [mode, setMode] = useState(initial.mode);
  const [confirm, setConfirm] = useState(initial.confirmEmail);
  const wizard = Boolean(props.formId);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await save({ section: 'signup', value: { mode, confirmEmail: confirm } });
  }
  const choices = (
    <RadioGroup value={mode} onValueChange={(v) => setMode(v as Signup['mode'])} aria-label={t('who')} className={cn('grid', wizard ? 'gap-3' : 'gap-2.5')}>
      <RadioCard value="open" title={t('modes.open')} description={t('modes.openText')} className={cn(wizard && 'p-5')} />
      <RadioCard value="invitation" title={t('modes.invitation')} description={t('modes.invitationText')} className={cn(wizard && 'p-5')} />
      <RadioCard value="buyers" title={t('modes.buyers')} description={t('modes.buyersText')} className={cn(wizard && 'p-5')} />
    </RadioGroup>
  );
  const preview = <SignupPreview mode={mode} confirm={confirm} />;
  const confirmLine = (
    <SwitchLine
      label={t('confirmLabel')}
      info={mail ? t('confirmText') : t('confirmNeedsMail')}
      checked={confirm}
      onCheckedChange={setConfirm}
      disabled={!mail && !confirm}
      extra={
        !mail && emailHref ? (
          <UiLink href={emailHref} className="shrink-0 text-sm font-medium text-brand-text underline underline-offset-4">
            {t('setUpEmail')}
          </UiLink>
        ) : null
      }
    />
  );
  if (wizard)
    return (
      <Form method="post" id={props.formId} onSubmit={submit}>
        <WizardColumns preview={<PreviewPane label={t('preview.title')}>{preview}</PreviewPane>}>
          <div className="flex flex-col gap-5">
            {choices}
            {/* Asking new people to confirm their address: off until e-mail is set up (the next step). */}
            <div className="rounded-lg border border-line px-5 py-4">{confirmLine}</div>
            <SettingsFailure failure={failure} />
          </div>
        </WizardColumns>
      </Form>
    );
  return (
    <Form method="post" onSubmit={submit}>
      <SettingsColumns preview={<PreviewPane label={t('preview.title')} href={`/${locale}/register`}>{preview}</PreviewPane>}>
        <Frame props={props} art={art.shield} title={t('title')} info={t('whoText')} footer={<SaveActions pending={pending} />}>
          {choices}
          <div className="border-t border-line pt-4">{confirmLine}</div>
          <SettingsFailure failure={failure} />
        </Frame>
      </SettingsColumns>
    </Form>
  );
}

/** The sign-up page as a visitor will find it under the chosen rule. */
function SignupPreview({ mode, confirm }: { mode: Signup['mode']; confirm: boolean }) {
  const t = useTranslations('settings.signup.preview');
  const school = usePreviewSchool();
  const compact = useCompactPreview();
  const field = (label: string) => (
    <span className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-fg-2">{label}</span>
      <span className="h-9 rounded-md bg-field ring-1 ring-line-field" />
    </span>
  );
  return (
    <BrowserWindow path="/register">
      <div className={cn('flex flex-col items-center gap-4 bg-brand-soft/60 px-5', compact ? 'py-4' : 'py-6')}>
        <div className={cn('flex w-full max-w-72 flex-col gap-3 rounded-lg bg-surface shadow-card', compact ? 'p-4' : 'p-5')}>
          <span className="flex items-center gap-2.5">
            <SchoolMark src={school.logo} name={school.name} className="size-7" />
            <span className="text-md font-semibold text-fg">{t('create')}</span>
          </span>
          {mode === 'buyers' ? (
            <span className="rounded-md bg-surface-2 p-3 text-sm text-fg-2">{t('buyers')}</span>
          ) : (
            <>
              {mode === 'invitation' ? field(t('code')) : null}
              {field(t('name'))}
              {field(t('email'))}
              <span className={cn(buttonVariants({ variant: 'primary', size: 'md' }), 'w-full')}>{t('submit')}</span>
              {confirm ? <span className="text-center text-xs text-fg-3">{t('confirm')}</span> : null}
            </>
          )}
        </div>
      </div>
    </BrowserWindow>
  );
}

/* ---------- Support contact ---------- */

export interface Support {
  email: string | null;
  url: string | null;
}

/** Where learners turn when they are locked out: shown on the recovery and sign-in pages. */
export function SupportSection({ initial, ...props }: SectionProps & { initial: Support }) {
  const t = useTranslations('settings.support');
  const branding = useTranslations('settings.branding');
  const { save, pending, failure } = useSave(props);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (key: string) => String(data.get(key) ?? '').trim() || null;
    await save({ section: 'support', value: { email: text('email'), url: text('url') } });
  }
  return (
    <Form method="post" id={props.formId} onSubmit={submit}>
      <Frame props={props} art={art.email} title={t('title')} info={t('info')} footer={<SaveActions pending={pending} />}>
        <FieldGrid>
          <Field>
            <Label info={t('emailText')}>{t('email')}</Label>
            <Input name="email" type="email" dir="ltr" maxLength={254} autoComplete="off" className="text-start" defaultValue={initial.email ?? ''} />
            <FieldError match="typeMismatch">{t('emailInvalid')}</FieldError>
          </Field>
          <Field>
            <Label info={t('urlText')}>{t('url')}</Label>
            <Input name="url" type="url" dir="ltr" maxLength={2048} className="text-start" defaultValue={initial.url ?? ''} placeholder="https://" />
            <FieldError match="typeMismatch">{branding('urlInvalid')}</FieldError>
          </Field>
        </FieldGrid>
        <SettingsFailure failure={failure} />
      </Frame>
    </Form>
  );
}

/* ---------- E-mail (SMTP) ---------- */

export interface Smtp {
  host: string;
  port: number;
  from: string;
  tls: 'implicit' | 'starttls';
  user: string | null;
}

/**
 * A lasting state said in one line, its explanation behind the ⓘ: one ⓘ only, so the line leads
 * with what is missing (an unplugged cable) rather than a second information sign.
 */
function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div role="status" className="flex items-center gap-3 rounded-lg bg-brand-wash px-4 py-3 ring-1 ring-brand-soft ring-inset">
      <Unplug aria-hidden className="size-5 shrink-0 text-brand-text" />
      <div className="flex min-w-0 flex-wrap items-center gap-1 text-base font-medium text-fg">
        {title}
        <InfoTip about={title}>{children}</InfoTip>
      </div>
    </div>
  );
}

/** A message from the school as a learner's inbox shows it: the sender, the subject and the school's colours. */
function EmailPreview({ from }: { from: string }) {
  const t = useTranslations('settings.email.preview');
  const school = usePreviewSchool();
  const [course] = usePreviewCourses(1);
  const id = 'mail-' + useId().replace(/[^\w-]/g, '');
  return (
    <div id={id} aria-hidden className="pointer-events-none w-full overflow-hidden rounded-lg bg-surface shadow-card ring-1 ring-line select-none">
      <BrandStyle color={school.brandColor} scope={'#' + id} />
      <div className="flex flex-col gap-1 border-b border-line px-4 py-3 text-sm">
        <span className="truncate font-semibold text-fg">{t('subject', { name: school.name })}</span>
        <span className="flex min-w-0 items-center gap-1.5 text-xs text-fg-2">
          <span className="shrink-0 font-medium text-fg">{school.name}</span>
          <Ltr className="truncate text-fg-3">{'<' + (from.trim() || 'school@example.com') + '>'}</Ltr>
        </span>
      </div>
      <div className="flex flex-col items-start gap-3 bg-canvas p-5">
        <span className="flex items-center gap-2">
          <SchoolMark src={school.logo} name={school.name} className="size-7" />
          <span dir="auto" className="text-sm font-semibold text-fg">{school.name}</span>
        </span>
        <div className="flex w-full flex-col items-start gap-3 rounded-md bg-surface p-4 shadow-card">
          <span className="text-md font-semibold text-fg">{t('greeting')}</span>
          <span className="text-sm text-fg-2">{t('body', { name: school.name, course: course!.title })}</span>
          <span className={cn(buttonVariants({ variant: 'primary', size: 'sm' }), 'mt-1 pointer-coarse:min-h-0')}>{t('button')}</span>
        </div>
      </div>
    </div>
  );
}

export function EmailSection({
  initial,
  locale,
  testTo,
  ...props
}: SectionProps & { initial: Smtp | null; locale: Locale; testTo: string }) {
  const t = useTranslations('settings.email');
  const router = useRouter();
  const { save, pending, failure, setFailure } = useSave(props);
  const [tls, setTls] = useState<Smtp['tls']>(initial?.tls ?? 'starttls');
  const [port, setPort] = useState(String(initial?.port ?? 587));
  const [from, setFrom] = useState(initial?.from ?? '');
  const [to, setTo] = useState(testTo);
  const [testing, setTesting] = useState(false);
  const [test, setTest] = useState<{ ok: true } | ApiFailure | null>(null);
  const testHeading = useId();
  const value = (form: HTMLFormElement) => {
    const data = new FormData(form);
    const user = String(data.get('user') ?? '').trim();
    const pass = String(data.get('pass') ?? '');
    return {
      host: String(data.get('host')).trim(),
      port: Number(port),
      tls,
      from: from.trim(),
      ...(user ? { auth: { user, pass } } : {}),
    };
  };
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await save({ section: 'smtp', value: value(event.currentTarget) });
    setTest(null);
  }
  // In the wizard the step's button saves and moves on, so the test saves what is typed first
  // and stays on the step to show its result.
  const wizard = Boolean(props.formId);
  async function sendTest() {
    if (wizard) {
      const form = document.getElementById(props.formId!);
      if (!(form instanceof HTMLFormElement) || !form.reportValidity()) return;
      if (!(await save({ section: 'smtp', value: value(form) }, { stay: true }))) return;
    }
    setTesting(true);
    setTest(null);
    const result = await call(api(origin()).api.admin.settings['test-email'].$post({ json: { to: to.trim(), locale } }));
    setTesting(false);
    setTest(result.ok ? { ok: true } : result);
    if (result.ok) toast.success(t('testSent'));
    setFailure(null);
    router.refresh();
  }
  const ready = Boolean(initial) || wizard;
  const testBody = (
    <div className="flex flex-col gap-4">
      <Field>
        <Label>{t('testTo')}</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input type="email" dir="ltr" className="min-w-0 text-start sm:flex-1" value={to} onChange={(e) => setTo(e.target.value)} disabled={!ready} />
          <Button variant="secondary" type="button" className="self-center sm:self-auto" onClick={sendTest} disabled={!ready || pending || testing || !to.trim()}>
            <Send aria-hidden className="icon-dir" />
            {t('sendTest')}
          </Button>
        </div>
      </Field>
      {test && 'ok' in test && test.ok ? (
        <Alert tone="success" title={t('testSent')}>
          {t.rich('testSentText', { email: () => <Ltr>{to}</Ltr> })}
        </Alert>
      ) : test && !test.ok ? (
        <SettingsFailure failure={test} />
      ) : null}
    </div>
  );
  const disconnect = initial ? (
    <Button variant="danger-ghost" type="button" className="me-auto" onClick={() => save({ section: 'smtp', value: null })} disabled={pending}>
      <Unplug aria-hidden />
      {t('disconnect')}
    </Button>
  ) : null;
  const server = (
    <Frame
      props={props}
      art={art.email}
      title={t('server')}
      info={t('serverText')}
      action={wizard ? undefined : <StatusBadge connected={Boolean(initial)} />}
      footer={
        <>
          {disconnect}
          <SaveActions pending={pending} />
        </>
      }
    >
      {!initial ? <Notice title={t('missing')}>{t('missingText')}</Notice> : null}
      {wizard && initial ? <div>{disconnect}</div> : null}
      <FieldGrid className="grid-cols-[minmax(0,1fr)_6rem] gap-x-3 sm:grid-cols-[minmax(0,1fr)_8rem] sm:gap-x-5">
        <Field>
          <Label info={t('serverText')}>{t('host')}</Label>
          <Input name="host" required dir="ltr" className="text-start" defaultValue={initial?.host ?? ''} placeholder="smtp.example.com" />
          <FieldError match="valueMissing">{t('hostMissing')}</FieldError>
        </Field>
        <Field>
          <Label>{t('port')}</Label>
          <Input type="number" min={1} max={65535} required dir="ltr" className="num w-full text-start" value={port} onChange={(e) => setPort(e.target.value)} />
          <FieldError match="rangeOverflow">{t('portInvalid')}</FieldError>
        </Field>
        <div className="col-span-2 flex flex-col gap-2">
          <span id={testHeading + '-security'} className="text-sm font-medium text-fg">
            {t('security')}
          </span>
          <RadioGroup
            value={tls}
            onValueChange={(v) => {
              setTls(v as Smtp['tls']);
              setPort(v === 'implicit' ? '465' : '587');
            }}
            aria-labelledby={testHeading + '-security'}
            className={cn('grid gap-2.5', !wizard && 'sm:grid-cols-2')}
          >
            <RadioCard value="starttls" title={t('starttls')} description={t('starttlsText')} />
            <RadioCard value="implicit" title={t('implicit')} description={t('implicitText')} />
          </RadioGroup>
        </div>
        <Field className="col-span-2">
          <Label info={t('fromText')}>{t('from')}</Label>
          <Input name="from" type="email" required dir="ltr" className="text-start" value={from} onChange={(e) => setFrom(e.target.value)} placeholder="school@example.com" />
          <FieldError match="valueMissing">{t('fromMissing')}</FieldError>
          <FieldError match="typeMismatch">{t('fromInvalid')}</FieldError>
        </Field>
      </FieldGrid>
      <FieldGrid>
        <Field>
          <Label optional={t('optional')}>{t('user')}</Label>
          <Input name="user" dir="ltr" className="text-start" autoComplete="off" defaultValue={initial?.user ?? ''} />
        </Field>
        <Field>
          <Label info={initial?.user ? t('passAgain') : undefined} optional={initial?.user ? undefined : t('optional')}>
            {t('pass')}
          </Label>
          <Input name="pass" type="password" autoComplete="new-password" />
        </Field>
      </FieldGrid>
      <SettingsFailure failure={failure} />
    </Frame>
  );
  const preview = <EmailPreview from={from} />;
  if (wizard)
    return (
      <WizardColumns
        preview={
          <div className="flex min-w-0 flex-col gap-4">
            <PreviewPane label={t('preview.title')} className="flex-1">{preview}</PreviewPane>
            <section aria-labelledby={testHeading} className="flex flex-col gap-3 rounded-lg bg-surface p-4 ring-1 ring-line">
              <div className="flex items-center gap-1.5">
                <Send aria-hidden className="icon-dir size-4 shrink-0 text-fg-2" />
                <h2 id={testHeading} className="text-sm font-semibold text-fg">
                  {t('test')}
                </h2>
                <InfoTip about={t('test')}>{t('testText')}</InfoTip>
              </div>
              {testBody}
            </section>
          </div>
        }
      >
        <Form method="post" id={props.formId} onSubmit={submit}>
          {server}
        </Form>
      </WizardColumns>
    );
  return (
    <SettingsColumns
      preview={
        <div className="flex min-w-0 flex-col gap-5">
          <Panel icon={<Send className="icon-dir" />} title={t('test')} info={initial ? t('testText') : t('testNeedsSave')}>
            {testBody}
          </Panel>
          <PreviewPane label={t('preview.title')} phone className="flex-1">
            {preview}
          </PreviewPane>
        </div>
      }
    >
      <Form method="post" onSubmit={submit} className="flex-1">
        {server}
      </Form>
    </SettingsColumns>
  );
}

/* ---------- Google sign-in ---------- */

const GOOGLE_CONSOLE = 'https://console.cloud.google.com/apis/credentials';

export function GoogleSection({
  clientId,
  callbackUrl,
  consoleTerms,
  ...props
}: SectionProps & {
  clientId: string | null;
  callbackUrl: string;
  consoleTerms?: Record<'callback' | 'clientId' | 'clientSecret', string>;
}) {
  const t = useTranslations('settings.google');
  const google = useTranslations('setup.steps.google');
  const locale = useLocale();
  const label = (key: 'callback' | 'clientId' | 'clientSecret') => t(consoleTerms ? `wizardLabels.${key}` : key);
  const term = (key: 'callback' | 'clientId' | 'clientSecret') =>
    consoleTerms ? <bdi lang="en" dir="ltr">{consoleTerms[key]}</bdi> : undefined;
  const wizard = Boolean(props.formId);
  const { save, pending, failure } = useSave(props);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await save({
      section: 'google',
      value: { clientId: String(data.get('clientId')).trim(), clientSecret: String(data.get('clientSecret')).trim() },
    });
  }
  const disconnect = clientId ? (
    <Button variant="danger-ghost" type="button" className="me-auto" onClick={() => save({ section: 'google', value: null })} disabled={pending}>
      <Unplug aria-hidden />
      {t('disconnect')}
    </Button>
  ) : null;
  const steps = [t('how.create'), t('how.address'), t('how.paste')];
  const how = (
    <ol className={cn('flex flex-col', wizard ? 'gap-4' : 'gap-3')}>
      {steps.map((step, i) => (
        <li key={i} className="flex items-start gap-3 text-sm text-fg-2">
          <span className="num grid size-6 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-semibold text-on-brand-soft">{i + 1}</span>
          <span className="pt-0.5">{step}</span>
        </li>
      ))}
    </ol>
  );
  const consoleLink = (
    <LinkButton variant="secondary" size={wizard ? 'md' : 'sm'} href={GOOGLE_CONSOLE} target="_blank" rel="noreferrer" className="self-start">
      <ProviderMark service="google" className="size-4" />
      {t('how.console')}
      <ExternalLink aria-hidden />
    </LinkButton>
  );
  const panel = (
    <Frame
      props={props}
      art={art.lock}
      title={t('title')}
      info={t('text')}
      action={wizard ? (clientId ? disconnect : undefined) : <StatusBadge connected={Boolean(clientId)} />}
      footer={
        <>
          {disconnect}
          <SaveActions pending={pending} />
        </>
      }
    >
      {!wizard && !clientId ? <Notice title={t('missing')}>{t('missingText')}</Notice> : null}
      <div className={cn('flex flex-col border-b border-line pb-5', wizard ? 'gap-4' : 'gap-3')}>
        {how}
        {consoleLink}
      </div>
      <CopyValue
        label={label('callback')}
        value={callbackUrl}
        info={wizard ? google.rich('consoleHelp', { term: () => term('callback') }) : t('callbackInfo')}
      />
      <Field>
        <Label info={term('clientId')}>{label('clientId')}</Label>
        <Input name="clientId" required dir="ltr" className="text-start" autoComplete="off" defaultValue={clientId ?? ''} />
        <FieldError match="valueMissing">{t('clientIdMissing')}</FieldError>
      </Field>
      <Field>
        <Label info={clientId ? t('secretAgain') : term('clientSecret')}>{label('clientSecret')}</Label>
        <Input name="clientSecret" type="password" required autoComplete="new-password" />
        <FieldError match="valueMissing">{t('clientSecretMissing')}</FieldError>
      </Field>
      <SettingsFailure failure={failure} />
    </Frame>
  );
  const preview = <GooglePreview on={Boolean(clientId)} />;
  if (wizard)
    return (
      <Form method="post" id={props.formId} onSubmit={submit}>
        <WizardColumns
          preview={
            <PreviewPane label={t('preview.title')}>{preview}</PreviewPane>
          }
        >
          <div className="flex flex-col gap-5">{panel}</div>
        </WizardColumns>
      </Form>
    );
  return (
    <SettingsColumns
      preview={
        <PreviewPane label={t('preview.title')} href={`/${locale}/sign-in`}>
          {preview}
        </PreviewPane>
      }
    >
      <Form method="post" onSubmit={submit} className="flex-1">
        {panel}
      </Form>
    </SettingsColumns>
  );
}

/** The school's sign-in page with the Google button, faded until Google is connected. */
function GooglePreview({ on }: { on: boolean }) {
  const t = useTranslations('settings.google.preview');
  const school = usePreviewSchool();
  const compact = useCompactPreview();
  return (
    <BrowserWindow path="/sign-in">
      <div className={cn('flex flex-col items-center bg-brand-soft/60 px-5', compact ? 'py-4' : 'py-6')}>
        <div className={cn('flex w-full max-w-72 flex-col gap-3 rounded-lg bg-surface shadow-card', compact ? 'p-4' : 'p-5')}>
          <span className="flex items-center gap-2.5">
            <SchoolMark src={school.logo} name={school.name} className="size-7" />
            <span className="text-md font-semibold text-fg">{t('signIn')}</span>
          </span>
          {[t('email'), t('password')].map((label) => (
            <span key={label} className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-fg-2">{label}</span>
              <span className="h-9 rounded-md bg-field ring-1 ring-line-field" />
            </span>
          ))}
          <span className={cn(buttonVariants({ variant: 'primary', size: 'md' }), 'w-full')}>{t('signIn')}</span>
          {/* Not connected yet: a dashed, greyed outline of the button, its words still readable. */}
          <span
            className={cn(
              buttonVariants({ variant: 'secondary', size: 'md' }),
              'w-full ring-1 ring-line-field',
              !on && 'border border-dashed border-line-strong bg-surface-2 text-fg-2 shadow-none ring-0',
            )}
          >
            <ProviderMark service="google" className={cn('size-4', !on && 'grayscale')} />
            {t('button')}
          </span>
          {!on ? <span className="text-center text-xs text-fg-3">{t('off')}</span> : null}
        </div>
      </div>
    </BrowserWindow>
  );
}

/* ---------- Payments (Stripe) ---------- */

export function PaymentsSection({ connected, webhookUrl, ...props }: SectionProps & { connected: boolean; webhookUrl: string }) {
  const t = useTranslations('settings.payments');
  const { save, pending, failure } = useSave(props);
  const wizard = Boolean(props.formId);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await save({
      section: 'stripe',
      value: { secretKey: String(data.get('secretKey')).trim(), webhookSecret: String(data.get('webhookSecret')).trim() },
    });
  }
  const disconnect = connected ? (
    <Button variant="danger-ghost" type="button" className="me-auto" onClick={() => save({ section: 'stripe', value: null })} disabled={pending}>
      <Unplug aria-hidden />
      {t('disconnect')}
    </Button>
  ) : null;
  return (
    <Form method="post" id={props.formId} onSubmit={submit}>
      <Frame
        props={props}
        art={art.payments}
        title={t('title')}
        info={t('text')}
        action={wizard ? (connected ? disconnect : undefined) : <StatusBadge connected={connected} />}
        footer={
          <>
            {disconnect}
            <SaveActions pending={pending} />
          </>
        }
      >
        {!wizard && !connected ? <Notice title={t('missing')}>{t('missingText')}</Notice> : null}
        <FieldGrid>
          <div className="min-w-0 sm:col-span-2">
            <CopyValue label={t('webhookUrl')} value={webhookUrl} info={t('webhookUrlInfo')} />
          </div>
          <Field>
            <Label info={connected ? t('replaceText') : undefined}>{t('secretKey')}</Label>
            <Input name="secretKey" type="password" required dir="ltr" autoComplete="off" placeholder="sk_…" className="text-start" />
            <FieldError match="valueMissing">{t('secretKeyMissing')}</FieldError>
          </Field>
          <Field>
            <Label info={t('webhookInfo')}>{t('webhookSecret')}</Label>
            <Input name="webhookSecret" type="password" required dir="ltr" autoComplete="off" placeholder="whsec_…" className="text-start" />
            <FieldError match="valueMissing">{t('webhookSecretMissing')}</FieldError>
          </Field>
        </FieldGrid>
        <SettingsFailure failure={failure} />
      </Frame>
    </Form>
  );
}
