'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Fingerprint, Smartphone } from 'lucide-react';
import { AccountCard, Alert, Badge, Button, Field, FieldLabel, Input, art, toast } from '@platform/ui';
import { Verify } from './verify';

/** One way of proving it is you: its icon, name, one line, its state and its action. */
function Method({ icon, title, text, state, children }: { icon: React.ReactNode; title: string; text: string; state?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 rounded-md border border-line p-4">
      <div className="flex items-start gap-3">
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-md bg-surface-2 text-fg-2 [&_svg]:size-4.5">
          {icon}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 className="text-base font-semibold text-fg">{title}</h3>
          <p className="text-sm text-fg-3">{text}</p>
        </div>
        {state}
      </div>
      {children}
    </div>
  );
}

/** Two-step verification with an authenticator app, and passkeys, as one card of the profile. */
export function SecurityProfile({ enabled, required }: { enabled: boolean; required: boolean }) {
  const t = useTranslations('accounts.security'),
    router = useRouter();
  const [password, setPassword] = useState(''),
    [setup, setSetup] = useState<{ totpURI: string; backupCodes: string[] } | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  async function begin(passkey: boolean) {
    setBusy(true);
    setError(false);
    try {
      const { securityClient } = await import('./auth-security-client');
      if (passkey) {
        const r = await securityClient.passkey.addPasskey();
        if (r.error) setError(true);
        else toast.success(t('added'));
      } else {
        const r = await securityClient.twoFactor.enable(password ? { password } : {});
        if (r.error) setError(true);
        else if (r.data?.method === 'totp') setSetup(r.data);
        setPassword('');
      }
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <AccountCard art={art.shield} title={t('title')} description={t('cardText')}>
      {required && <Alert tone="warning" title={t('required')} />}
      <Method
        icon={<Smartphone />}
        title={t('twoStepTitle')}
        text={enabled ? t('enabled') : t('twoStepText')}
        state={enabled ? <Badge tone="success">{t('on')}</Badge> : <Badge>{t('off')}</Badge>}
      >
        {!enabled && !setup && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <Field className="min-w-0 flex-1">
              <FieldLabel>{t('password')}</FieldLabel>
              <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Button variant="secondary" onClick={() => begin(false)} disabled={busy}>
              {t('enable')}
            </Button>
          </div>
        )}
        {setup && (
          <div className="flex flex-col gap-4">
            <Field>
              <FieldLabel>{t('secret')}</FieldLabel>
              <Input readOnly dir="ltr" value={new URL(setup.totpURI).searchParams.get('secret') ?? ''} />
            </Field>
            <div className="flex flex-col gap-2">
              <h4 className="text-sm font-medium text-fg">{t('codes')}</h4>
              <ul dir="ltr" className="grid grid-cols-2 gap-2 rounded-md bg-surface-2 p-3 sm:grid-cols-4">
                {setup.backupCodes.map((c) => (
                  <li key={c}>
                    <code className="text-sm text-fg">{c}</code>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
        {(setup || (required && enabled)) && (
          <Verify
            onVerified={() => {
              setSetup(null);
              router.refresh();
            }}
          />
        )}
      </Method>
      <Method icon={<Fingerprint />} title={t('passkeysTitle')} text={t('passkeysText')}>
        <div>
          <Button variant="secondary" onClick={() => begin(true)} disabled={busy}>
            {t('addKey')}
          </Button>
        </div>
      </Method>
      {error && <Alert tone="danger" title={t('failure')} />}
    </AccountCard>
  );
}
