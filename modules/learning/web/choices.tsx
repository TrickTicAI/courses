'use client';
import { useTranslations } from 'next-intl';
import { SaveForm, Toggle } from './form';
export function SwitchForm({
  path,
  data = {},
  label,
  enabled,
}: {
  path: string;
  data?: Record<string, unknown>;
  label: string;
  enabled: boolean;
}) {
  const t = useTranslations('learning');
  return (
    <SaveForm
      path={path}
      label={t('save')}
      secondary
      payload={(f) => ({ ...data, enabled: f.has('enabled') })}
    >
      <Toggle name="enabled" initial={enabled} label={label} />
    </SaveForm>
  );
}
