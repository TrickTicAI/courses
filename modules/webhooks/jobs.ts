import { z } from 'zod';
import { job } from '../../platform/jobs/definition';
import { deliver } from './server/delivery';
export const jobs = [job('webhooks.deliver', z.object({ id: z.uuid() }), ({ id }) => deliver(id))];
