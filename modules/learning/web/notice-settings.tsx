import { type InterfaceLocale } from '../../../platform/i18n/locales';
import { getTranslations } from 'next-intl/server';
import { Card } from '@platform/ui';
import { choices, kinds } from '../../notifications';
import { NoticeSwitch } from './notice-switches';

/** Which notifications the learner gets, as a card of switches beside their notifications. */
export async function NoticeSettings({ userId, locale }: { userId: string; locale: InterfaceLocale }) {
  const rows = await choices(userId),
    t = await getTranslations({ locale, namespace: 'learning' });
  return (
    <Card className="gap-2 p-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-md font-semibold text-fg">{t('preferences')}</h2>
        <p className="text-sm text-fg-3">{t('preferencesText')}</p>
      </div>
      <div className="flex flex-col">
        {kinds.map((kind) => (
          <NoticeSwitch
            key={kind}
            kind={kind}
            label={t(kind === 'reply' ? 'replyNotice' : kind)}
            enabled={rows.find((r) => r.kind === kind)?.enabled ?? true}
          />
        ))}
      </div>
    </Card>
  );
}
