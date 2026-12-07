'use client';
import { useState, type ComponentProps } from 'react';
import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { BookOpen, Bot, KeyRound, Webhook } from 'lucide-react';
import { Button, LinkButton, PageBar, PageBody, Tab, Tabs, TabsList, TabsPanel } from '@platform/ui';
import { TokenPanel } from './tokens';
import { AgentAddresses } from './summary';

const WebhookPanel = dynamic(() => import('./webhooks').then((module) => module.WebhookPanel));
const ProviderPanel = dynamic(() => import('./provider').then((module) => module.ProviderPanel));

/**
 * Developer tools: access tokens, outgoing webhooks and the AI connection as tabs under the title.
 * The open tab's add button sits in the title line; creating opens a dialog.
 */
export function Developer({
  owner,
  initial,
  reference,
  tokens,
  origin,
}: {
  owner: boolean;
  initial: string;
  reference: string;
  /** The site's address, for the agent addresses under the tokens. */
  origin: string;
  tokens: ComponentProps<typeof TokenPanel>['initial'];
}) {
  const t = useTranslations('access-tokens'),
    [tab, setTab] = useState(initial),
    // Each list opens its own create dialog when the title line's button asks for it.
    [creating, setCreating] = useState<'tokens' | 'hooks' | null>(null);
  const create =
    tab === 'tokens' ? (
      <Button variant="primary" onClick={() => setCreating('tokens')}>
        {t('create')}
      </Button>
    ) : tab === 'hooks' ? (
      <Button variant="primary" onClick={() => setCreating('hooks')}>
        {t('addHook')}
      </Button>
    ) : null;
  const tokenPanel = (
    <TokenPanel initial={tokens} owner={owner} creating={creating === 'tokens'} onCreating={(on) => setCreating(on ? 'tokens' : null)} />
  );
  return (
    <>
      <PageBar
        title={t('nav')}
        info={t('page.description')}
        actions={
          <>
            <LinkButton variant="secondary" href={reference}>
              <BookOpen aria-hidden />
              {t('reference')}
            </LinkButton>
            {create}
          </>
        }
      />
      <PageBody>
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList aria-label={t('nav')}>
            <Tab value="tokens">
              <KeyRound aria-hidden />
              {t('tokens')}
            </Tab>
            {owner && (
              <Tab value="hooks">
                <Webhook aria-hidden />
                {t('hooks')}
              </Tab>
            )}
            {owner && (
              <Tab value="ai">
                <Bot aria-hidden />
                {t('ai')}
              </Tab>
            )}
          </TabsList>
          <TabsPanel value="tokens">
            {tab === 'tokens' &&
              (owner ? (
                // Each tab is its own part: the tokens, then the addresses an agent uses them with.
                <div className="flex flex-col gap-5">
                  {tokenPanel}
                  <AgentAddresses origin={origin} />
                </div>
              ) : (
                tokenPanel
              ))}
          </TabsPanel>
          {owner && (
            <TabsPanel value="hooks">
              {tab === 'hooks' && <WebhookPanel creating={creating === 'hooks'} onCreating={(on) => setCreating(on ? 'hooks' : null)} />}
            </TabsPanel>
          )}
          {owner && (
            <TabsPanel value="ai">
              {tab === 'ai' && <ProviderPanel />}
            </TabsPanel>
          )}
        </Tabs>
      </PageBody>
    </>
  );
}
