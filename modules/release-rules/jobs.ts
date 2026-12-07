import { z } from 'zod';
import { job } from '../../platform/jobs/definition';
import { deliverUnlocks } from './server/delivery';
export const jobs = [
  job(
    'release-rules.evaluate',
    z.object({ courseId: z.uuid(), userId: z.string() }),
    deliverUnlocks,
  ),
];
