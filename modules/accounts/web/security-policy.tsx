'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Building2, ShieldCheck, Unplug } from 'lucide-react';
import {
  Avatar,
  Badge,
  BrandStyle,
  Button,
  Field,
  FieldGrid,
  FieldInline,
  FieldLabel,
  InfoTip,
  Input,
  PageColumns,
  Panel,
  Stage,
  Switch,
  art,
  cn,
  toast,
} from '@platform/ui';
import { api } from '../../../platform/http/client';
import { call, origin } from '../../../platform/http/browser';
import type { securityPolicy } from '../server/security';
import type { teamSecondStep } from '../server/people';
import { CopyField } from './client';
import { EmailText } from './email-text';

type Policy = Awaited<ReturnType<typeof securityPolicy>>;
type Team = Awaited<ReturnType<typeof teamSecondStep>>;

/** Sign-in security: the second step for the team, single sign-on, and how the sign-in page will look. */
export function PolicyForm({
  initial,
  team,
  school,
  color,
  me,
}: {
  initial: Policy;
  team: Team;
  school: string;
  /** The school's brand colour: the preview is a customer page and wears it. */
  color: string;
  me: string;
}) {
  const t = useTranslations('accounts.security'),
    tr = useTranslations('accounts.roles'),
    router = useRouter();
  const [required, setRequired] = useState(initial.required),
    [name, setName] = useState(initial.provider?.name ?? ''),
    [issuer, setIssuer] = useState(initial.provider?.issuer ?? '');
  const [clientId, setId] = useState(initial.provider?.clientId ?? ''),
    [clientSecret, setSecret] = useState(''),
    [busy, setBusy] = useState(false);
  const saved = initial.provider;

  /** One endpoint holds both settings: each part sends its own change and the other part as saved. */
  async function save(next: { required: boolean; provider: 'form' | 'saved' | null }) {
    setBusy(true);
    try {
      const provider =
        next.provider === 'form'
          ? issuer || name || clientId
            ? { name, issuer, clientId, clientSecret }
            : null
          : next.provider === 'saved' && saved
            ? { name: saved.name, issuer: saved.issuer, clientId: saved.clientId, clientSecret: '' }
            : null;
      const r = await call(
        api(origin()).api.admin.accounts.security.$put({
          json: { required: next.required, provider },
        }),
      );
      if (r.ok) {
        setSecret('');
        if (next.provider === null) {
          setName('');
          setIssuer('');
          setId('');
        }
        toast.success(t('saved'));
        router.refresh();
        return true;
      }
      toast.error(t('failure'));
      return false;
    } finally {
      setBusy(false);
    }
  }
  const ready = team.filter((p) => p.on).length;
  return (
    <PageColumns
      asideLabel={t('previewLabel')}
      aside={
        <SignInPreview school={school} color={color} provider={name.trim()} required={required} />
      }
    >
      <Panel icon={<ShieldCheck />} title={t('twoStep')} info={t('twoStepInfo')}>
        <FieldInline className="items-center justify-between gap-4 rounded-lg bg-surface-2 px-4 py-3">
          <span className="min-w-0">
            <FieldLabel className="inline font-medium">{t('policy')}</FieldLabel>
            {/* A word joiner keeps the ⓘ on the last word's line, so it never stands alone. */}
            <span className="whitespace-nowrap">
              {'\u2060'}
              <InfoTip about={t('policy')} className="ms-1 inline-flex align-middle">
                {t('policyInfo')}
              </InfoTip>
            </span>
          </span>
          <Switch
            checked={required}
            disabled={busy}
            onCheckedChange={async (value) => {
              setRequired(value);
              if (!(await save({ required: value, provider: saved ? 'saved' : null })))
                setRequired(!value);
            }}
          />
        </FieldInline>
        <div className="-mx-5 -mb-5 flex flex-col border-t border-line">
          <div className="flex items-center justify-between gap-3 bg-surface-2/50 px-5 py-2.5">
            <h3 className="text-sm font-medium text-fg-2">{t('team')}</h3>
            <Badge
              tone={ready === team.length ? 'success' : 'warning'}
              dot
              className="shrink-0 whitespace-nowrap"
            >
              {t('teamReady', { ready, total: team.length })}
            </Badge>
          </div>
          <ul
            className="flex flex-col divide-y divide-line border-t border-line"
            aria-label={t('team')}
          >
            {team.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-5 py-3">
                <Avatar name={p.name} size="md" decorative />
                {/* On a phone the badge shares the name's line, so the email gets the row's whole width. */}
                <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3">
                  <span className="min-w-0 font-medium wrap-break-word text-fg">
                    {p.name}
                    {p.id === me ? (
                      <span className="ms-1.5 font-normal text-fg-3">{t('you')}</span>
                    ) : null}
                  </span>
                  <span className="col-start-2 row-start-1 sm:row-span-2">
                    {p.on ? (
                      <Badge tone="success" dot>
                        {t('stepOn')}
                      </Badge>
                    ) : (
                      <Badge tone="neutral">{t('stepOff')}</Badge>
                    )}
                  </span>
                  <span className="flex min-w-0 flex-col text-sm text-fg-3 max-sm:col-span-2 sm:flex-row sm:gap-1.5">
                    <span className="shrink-0">
                      {tr(p.role)}
                      <span aria-hidden className="max-sm:hidden">
                        {' '}
                        ·
                      </span>
                    </span>
                    <EmailText value={p.email} className="min-w-0 rtl:text-end" />
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </Panel>

      <Panel
        icon={<Building2 />}
        title={t('oidc')}
        info={t('oidcInfo')}
        action={
          saved ? (
            <Badge tone="success" dot>
              {t('connected')}
            </Badge>
          ) : (
            <Badge tone="neutral">{t('notConnected')}</Badge>
          )
        }
        footer={
          <>
            {saved ? (
              <Button
                variant="danger-ghost"
                disabled={busy}
                onClick={() => save({ required, provider: null })}
                className="me-auto"
              >
                <Unplug aria-hidden />
                {t('disconnect')}
              </Button>
            ) : null}
            <Button
              variant="primary"
              disabled={busy}
              onClick={() => save({ required, provider: 'form' })}
              className="max-sm:w-full"
            >
              {t('save')}
            </Button>
          </>
        }
      >
        <fieldset disabled={busy} className="contents">
          <FieldGrid>
            <Field>
              <FieldLabel>{t('provider')}</FieldLabel>
              <Input value={name} placeholder="Okta" onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field>
              <FieldLabel>{t('client')}</FieldLabel>
              <Input
                dir="ltr"
                className="text-start rtl:text-end"
                value={clientId}
                onChange={(e) => setId(e.target.value)}
              />
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel>{t('issuer')}</FieldLabel>
              <Input
                type="url"
                dir="ltr"
                className="text-start rtl:text-end"
                placeholder="https://login.example.com"
                value={issuer}
                onChange={(e) => setIssuer(e.target.value)}
              />
            </Field>
            <Field className="sm:col-span-2">
              <span className="flex items-center gap-1">
                <FieldLabel>{t('secretField')}</FieldLabel>
                {saved ? <InfoTip about={t('secretField')}>{t('rotate')}</InfoTip> : null}
              </span>
              <Input
                dir="ltr"
                className="text-start rtl:text-end"
                autoComplete="new-password"
                type="password"
                placeholder={saved ? '••••••••••••' : undefined}
                value={clientSecret}
                onChange={(e) => setSecret(e.target.value)}
              />
            </Field>
            {saved ? (
              <div className="sm:col-span-2">
                <CopyField label={t('callback')} value={saved.callback} />
              </div>
            ) : null}
          </FieldGrid>
        </fieldset>
      </Panel>
    </PageColumns>
  );
}

/** The sign-in panel as people will see it: the single sign-on button appears as its name is typed. */
function SignInPreview({
  school,
  color,
  provider,
  required,
}: {
  school: string;
  color: string;
  provider: string;
  required: boolean;
}) {
  const t = useTranslations('accounts.security'),
    s = useTranslations('accounts.signIn');
  const field = (label: string) => (
    <span className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-fg">{label}</span>
      <span className="h-10 rounded-md border border-line-field bg-field" />
    </span>
  );
  return (
    <Stage label={t('previewLabel')} className="w-full max-sm:hidden">
      {/* A picture of the customer page, in the school's colour; nothing in it can be pressed. */}
      <BrandStyle color={color} scope="#sign-in-preview" />
      <div
        id="sign-in-preview"
        aria-hidden
        inert
        className="pointer-events-none flex w-full flex-col gap-4 rounded-lg bg-surface p-5 shadow-card select-none"
      >
        <div className="flex items-center gap-3">
          <img src={art.lock} alt="" className="size-10 object-contain" />
          <span className="flex min-w-0 flex-col">
            <span className="text-lg font-semibold text-fg">{s('title')}</span>
            <span className="truncate text-sm text-fg-3">{school}</span>
          </span>
        </div>
        {/* The single sign-on button always shows where it will sit; dashed and faint until a provider is named. */}
        <span
          className={cn(
            'flex h-10 items-center justify-center gap-2 rounded-md border bg-surface text-sm font-semibold',
            provider ? 'border-line-strong text-fg' : 'border-dashed border-line-strong text-fg-3',
          )}
        >
          <Building2 className="size-4" />
          {t('sso', { name: provider || 'Okta' })}
        </span>
        <span className="flex items-center gap-3 text-xs text-fg-3">
          <span className="h-px flex-1 bg-line" />
          {s('or')}
          <span className="h-px flex-1 bg-line" />
        </span>
        {field(s('email'))}
        {field(s('password'))}
        <span className="flex h-10 items-center justify-center rounded-md bg-brand text-sm font-semibold text-on-brand">
          {s('submit')}
        </span>
      </div>
      {/* The second step: in full when it is required, faint while it is not. */}
      <div
        aria-hidden
        inert
        className={cn(
          'pointer-events-none flex w-full flex-col gap-3 rounded-lg bg-surface p-5 shadow-card select-none',
          !required && 'opacity-50',
        )}
      >
        <span className="text-sm font-semibold text-fg">{t('previewStep')}</span>
        <span className="grid grid-cols-6 gap-1.5" dir="ltr">
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} className="h-10 rounded-md border border-line-field bg-field" />
          ))}
        </span>
        <span className="text-xs text-fg-3">{t('previewStepLine')}</span>
      </div>
    </Stage>
  );
}
