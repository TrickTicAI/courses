'use client';
import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Activity, Bot, Unplug } from 'lucide-react';
import {
  Badge,
  Button,
  Field,
  FieldGrid,
  FieldLabel,
  Form,
  InfoTip,
  Input,
  Ltr,
  PageColumns,
  Panel,
  RadioCard,
  RadioGroup,
  Skeleton,
  toast,
} from '@platform/ui';
import { client, data, useAction } from './common';
const service = () => client()['ai-writing'];
const status = () => data(service().provider.$get());
type Provider = 'openai' | 'anthropic' | 'compatible';

/** The AI connection the course editor writes with: the provider and its key, beside this month's use. */
export function ProviderPanel() {
  const t = useTranslations('access-tokens'),
    locale = useLocale(),
    { run, busy, feedback } = useAction(),
    [current, setCurrent] = useState<Awaited<ReturnType<typeof status>> | null>(null);
  const [provider, setProvider] = useState<Provider>('openai'),
    [model, setModel] = useState(''),
    [address, setAddress] = useState(''),
    [key, setKey] = useState('');
  const refresh = async (active = () => true) => {
    const s = await status();
    if (!active()) return;
    setCurrent(s);
    setProvider((s.provider as Provider) ?? 'openai');
    setModel(s.model);
    setAddress(s.address);
    setKey('');
  };
  useEffect(() => {
    let active = true;
    void run(() => refresh(() => active));
    return () => {
      active = false;
    };
  }, []);
  if (!current) return feedback ?? <Skeleton className="h-80 rounded-lg" />;
  const names: Record<Provider, string> = { openai: 'OpenAI', anthropic: 'Anthropic', compatible: t('compatible') };
  const number = new Intl.NumberFormat(locale);
  return (
    <PageColumns
      aside={
        // This month's use said in words, not two lone number cells.
        <Panel icon={<Activity />} title={t('thisMonth')}>
          <p className="text-base text-fg">
            {current.requests
              ? t.rich('usage', {
                  requests: current.requests,
                  tokens: number.format(current.tokens),
                  n: (chunks) => <span className="num font-semibold">{chunks}</span>,
                })
              : t('noUsage')}
          </p>
          <p className="text-sm text-fg-2">{t('usedFor')}</p>
        </Panel>
      }
    >
      <Form
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await data(
              service().provider.$put({
                json: { provider, model, key, ...(provider === 'compatible' ? { address } : {}) },
              }),
            );
            await refresh();
            toast.success(t('saved'));
          });
        }}
      >
        <Panel
          icon={<Bot />}
          title={t('ai')}
          info={t('aiInfo')}
          action={
            current.configured ? (
              <Badge tone="success" dot>
                {t('online')} · <Ltr>{current.model}</Ltr>
              </Badge>
            ) : (
              <Badge tone="neutral" dot>
                {t('offline')}
              </Badge>
            )
          }
          footer={
            <>
              {current.configured ? (
                <Button
                  type="button"
                  variant="danger-ghost"
                  className="me-auto"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await data(service().provider.$put({ json: null }));
                      await refresh();
                    })
                  }
                >
                  <Unplug aria-hidden />
                  {t('disconnect')}
                </Button>
              ) : null}
              {current.configured ? (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await data(service().verify.$post());
                      await refresh();
                      toast.success(t('verified'));
                    })
                  }
                >
                  {t('verify')}
                </Button>
              ) : null}
              <Button variant="primary" type="submit" disabled={busy}>
                {t('save')}
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-2">
            <span id="ai-provider" className="text-sm font-medium text-fg">
              {t('provider')}
            </span>
            <RadioGroup
              aria-labelledby="ai-provider"
              value={provider}
              onValueChange={(v) => {
                setProvider(v as Provider);
                setKey('');
              }}
              className="grid gap-2.5 sm:grid-cols-3"
            >
              {(['openai', 'anthropic', 'compatible'] as const).map((p) => (
                <RadioCard key={p} value={p} title={names[p]} />
              ))}
            </RadioGroup>
          </div>
          <FieldGrid>
            {provider === 'compatible' && (
              <Field className="sm:col-span-2">
                <FieldLabel>{t('base')}</FieldLabel>
                <Input
                  dir="ltr"
                  required
                  type="url"
                  className="text-start"
                  placeholder="https://"
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value);
                    setKey('');
                  }}
                />
              </Field>
            )}
            <Field>
              <span className="flex min-h-6 items-center">
                <FieldLabel>{t('model')}</FieldLabel>
              </span>
              <Input dir="ltr" className="text-start" value={model} required onChange={(e) => setModel(e.target.value)} />
            </Field>
            <Field>
              <span className="flex min-h-6 items-center gap-1">
                <FieldLabel>{t('key')}</FieldLabel>
                {current.configured ? <InfoTip about={t('key')}>{t('newKey')}</InfoTip> : null}
              </span>
              <Input
                autoComplete="new-password"
                dir="ltr"
                type="password"
                className="text-start"
                value={key}
                required={provider !== 'compatible'}
                onChange={(e) => setKey(e.target.value)}
              />
            </Field>
          </FieldGrid>
          {feedback}
        </Panel>
      </Form>
    </PageColumns>
  );
}
