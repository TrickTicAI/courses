import { eq, isNull } from 'drizzle-orm';
import { db, type Transaction } from '../../../platform/db';
import { sendRenderedEmail } from '../../../platform/email';
import { enqueue } from '../../../platform/jobs';
import { seal, unseal } from '../../../platform/settings/crypto';
import { billingMail } from '../db/schema';
import { messageSchema, renderBillingMail, type BillingMessage } from '../emails';
export async function eraseQueuedBillingMail(tx:Transaction, person:{email:string;emailVerified:boolean}, orderIds:string[]) {
  const pending=await tx.select().from(billingMail).where(isNull(billingMail.sentAt)).for('update');
  for (const row of pending) {
    const mail=messageSchema.parse(unseal('billing.email',row.payload));
    if ((mail.orderId && orderIds.includes(mail.orderId)) || (person.emailVerified && mail.to===person.email))
      await tx.delete(billingMail).where(eq(billingMail.id,row.id));
  }
}
export async function queueMail(tx: Transaction, message: BillingMessage, mailEnabled: boolean) {
  if (message.to === 'erased@redacted.invalid') return 'not_configured' as const;
  if (!mailEnabled && !message.claimUrl) return 'not_configured' as const;
  const [row] = await tx
    .insert(billingMail)
    .values({ payload: seal('billing.email', message) })
    .returning({ id: billingMail.id });
  await enqueue(tx, 'billing.email', { id: row.id });
  return 'queued' as const;
}
export async function deliverMail(id: string) {
  await db().transaction(async (tx) => {
    const [row] = await tx.select().from(billingMail).where(eq(billingMail.id, id)).for('update');
    if (!row || row.sentAt) return;
    const message = messageSchema.parse(unseal('billing.email', row.payload));
    if ((await sendRenderedEmail(renderBillingMail(message))).status !== 'sent')
      throw Error('email_not_configured');
    await tx
      .update(billingMail)
      .set({ sentAt: new Date(), payload: '' })
      .where(eq(billingMail.id, id));
  });
}
