'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Alert, Button, Field, FieldLabel, Input } from '@platform/ui';
export function Verify({ onVerified }: { onVerified: () => void }) {
  const t = useTranslations('accounts.security');
  const [code, setCode] = useState(''),
    [recovery, setRecovery] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  return (
    <form
      className="grid gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(false);
        try {
          const { securityClient } = await import('./auth-security-client');
          const result = recovery
            ? await securityClient.twoFactor.verifyBackupCode({ code })
            : await securityClient.twoFactor.verifyTotp({ code });
          if (result.error) setError(true);
          else onVerified();
        } catch {
          setError(true);
        } finally {
          setBusy(false);
        }
      }}
    >
      <Field>
        <FieldLabel>{t(recovery ? 'recovery' : 'code')}</FieldLabel>
        <Input
          autoComplete="one-time-code"
          dir="ltr"
          inputMode={recovery ? 'text' : 'numeric'}
          pattern={recovery ? undefined : '[0-9]{6}'}
          required
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
      </Field>
      {error && <Alert tone="danger" title={t('failure')} />}
      <Button variant="primary" type="submit" disabled={busy}>
        {t('verify')}
      </Button>
      <Button
        variant="plain"
        type="button"
        onClick={() => {
          setRecovery(!recovery);
          setCode('');
          setError(false);
        }}
      >
        {t(recovery ? 'useApp' : 'useRecovery')}
      </Button>
    </form>
  );
}
