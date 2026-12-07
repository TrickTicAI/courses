import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db } from '../../platform/db';
import { user } from '../../platform/db/schema';
import { job } from '../../platform/jobs/definition';
import { sendRenderedEmail } from '../../platform/email';
import { renderNotificationEmail } from './emails/notification';
import { notifications } from './db/schema';
import { runReminder } from './server/events';
export const jobs = [
  job(
    'courses.event-reminder',
    z.object({ id: z.uuid(), version: z.int().positive(), n: z.int().nonnegative() }),
    runReminder,
  ),
  job('courses.notification-email', z.object({ id: z.uuid() }), async ({ id }) => {
    await db().transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(notifications)
        .where(eq(notifications.id, id))
        .for('update');
      if (!row || row.mailStatus !== 'queued') return;
      const [recipient] = await tx
        .select({ email: user.email })
        .from(user)
        .where(eq(user.id, row.userId));
      const result = await sendRenderedEmail(
        renderNotificationEmail(recipient.email, row.type, row.titles, row.locale),
      );
      await tx
        .update(notifications)
        .set({ mailStatus: result.status })
        .where(eq(notifications.id, id));
    });
  }),
];
