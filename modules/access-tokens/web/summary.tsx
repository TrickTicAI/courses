'use client';
import { useTranslations } from 'next-intl';
import { Cable } from 'lucide-react';
import { CodeBox, Panel } from '@platform/ui';

/** Under the tokens: the two addresses an agent or a script uses with its token, ready to copy. */
export function AgentAddresses({ origin }: { origin: string }) {
  const t = useTranslations('access-tokens');
  const rows = [
    { label: t('summary.mcp'), value: origin + '/api/mcp' },
    { label: t('summary.api'), value: origin + '/api/v1' },
  ];
  return (
    <Panel icon={<Cable />} title={t('summary.agent')} info={t('summary.agentInfo')}>
      <dl className="grid gap-4 sm:grid-cols-2">
        {rows.map((row) => (
          <div key={row.label} className="flex min-w-0 flex-col gap-1.5">
            <dt className="text-sm font-medium text-fg">{row.label}</dt>
            <dd className="min-w-0">
              <CodeBox value={row.value} copyLabel={t('summary.copy', { what: row.label })} copied={t('copied')} failed={t('error')} />
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}
