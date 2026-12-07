import { z } from 'zod';
import { job } from '../../platform/jobs/definition';
import { removeVideoFiles } from '../storage';
import { clearUpload } from './server/uploads';
import { convert } from './server/conversion';
const payload = z.object({ id: z.uuid() });
export const jobs = [
  job('video.convert', payload, ({ id }) => convert(id)),
  job('video.cleanup', payload, async ({ id }) => {
    await clearUpload(id);
    await removeVideoFiles(id);
  }),
];
