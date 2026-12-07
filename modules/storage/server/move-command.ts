import { getPool } from '../../../platform/db';
import { getSetting } from '../../../platform/settings';
import { moveLegacyFiles } from '../../courses';
import { backend } from '../settings';
import { moveObjects } from './objects';
import { verifyBucket } from './backend';
const target = backend.parse(process.argv[2]);
const lock = await getPool().connect();
try {
  await lock.query('select pg_advisory_lock(140015)');
  if (target === 's3') {
    const config = await getSetting('storage.s3');
    if (!config) throw Error('Configure S3 in Settings first');
    await verifyBucket(config);
  }
  await moveLegacyFiles();
  const moved = await moveObjects(target);
  console.log('Verified and moved', moved, 'objects to', target);
} finally {
  lock.release(true);
  await getPool().end();
}
