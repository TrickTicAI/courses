import { z } from 'zod';
import { job } from '../../platform/jobs/definition';
import { sendRecovery } from './server/recovery';
import { openSession } from './server/checkout';
import { deliverMail } from './server/mail';
export const jobs = [
  job('billing.recovery', z.object({ orderId: z.uuid() }), ({ orderId }) => sendRecovery(orderId)),
  job('billing.email', z.object({ id: z.uuid() }), ({ id }) => deliverMail(id)),
  job('billing.checkout', z.object({ orderId: z.uuid() }), async ({ orderId }) => {
    await openSession(orderId);
  }),
];
