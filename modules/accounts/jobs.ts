import { z } from 'zod';
import { job } from '../../platform/jobs/definition';
import { unseal } from '../../platform/settings/crypto';
import { sendRenderedEmail } from '../../platform/email';
import { message, render } from './emails';
export const jobs = [
  job('accounts.email', z.object({ sealed: z.string() }), async ({ sealed }) => {
    const result = await sendRenderedEmail(render(message.parse(unseal('accounts.email', sealed))));
    if (result.status !== 'sent') throw Error('email_not_configured');
  }),
];
