import { direction } from '../../platform/i18n/locales';
import { messages } from '../../platform/i18n/messages.gen';
import { z } from 'zod';
import { getPool } from '../../platform/db';
import { job } from '../../platform/jobs/definition';
import { getSetting, setSetting } from '../../platform/settings';
import { sendRenderedEmail } from '../../platform/email';
import { backupStatus } from './server/health';
import { checkRelease } from './server/releases';

export async function checkBackup(now = Date.now()) {
  const state = backupStatus(await getSetting('system.backup'), now);
  if (state !== 'failed' && state !== 'overdue') return;
  if (
    now - (await getSetting('system.backupAlert')) < 24 * 3600_000 ||
    !(await getSetting('email.smtp'))
  )
    return;
  const locale = await getSetting('site.locale');
  const m = messages[locale].system;
  const { rows } = await getPool().query<{ email: string }>(
    'SELECT email FROM users WHERE role=$1 AND NOT banned',
    ['owner'],
  );
  for (const { email } of rows) {
    const text = m.status.backup[state];
    await sendRenderedEmail({
      to: email,
      subject: m.backupAlert,
      text,
      html: `<html lang="${locale}" dir="${direction(locale)}"><body><p>${text}</p></body></html>`,
    });
  }
  if (rows.length) await setSetting('system.backupAlert', now);
}
export const jobs = [
  job('system.inspect', z.object({}), async () => {
    await Promise.all([checkBackup(), checkRelease()]);
  }),
];
