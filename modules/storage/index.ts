import { enqueue } from '../../platform/jobs';
import type { Transaction } from '../../platform/db';
export function discardObject(tx: Transaction, key: string) {
  return enqueue(tx, 'storage.discard', { key });
}
export {
  removeVideoFiles,
  tempDirectory,
  openObject,
  putBuffer,
  putFile,
  moveObjects,
  storageUsed,
} from './server/objects';
export { mediaViewer, issueTicket, checkTicket, lifetime } from './server/tickets';
export { mediaRoot, verifyBucket } from './server/backend';
export { backend, s3Settings } from './settings';
export { configureStorage } from './server/configuration';
