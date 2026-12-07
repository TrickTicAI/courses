import { z } from 'zod';
import { job } from '../../platform/jobs/definition';
import { batchSize, deliverBatch } from './server/service';
export const jobs = [
  job(
    'broadcasts.batch',
    z.object({ id: z.uuid(), users: z.array(z.string()).max(batchSize) }),
    async ({ id, users }) => deliverBatch(id, users),
  ),
];
