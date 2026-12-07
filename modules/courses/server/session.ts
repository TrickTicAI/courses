import { appSession } from '../../../platform/auth/admin-session';
import { reject } from './common';
export async function currentUser(headers: Headers) {
  const signed = await appSession(headers);
  return signed?.needsSecondStep ? { ...signed.user, role: 'learner' } : signed?.user;
}
export async function signed(headers: Headers) {
  return (await currentUser(headers)) ?? reject(401, 'unauthenticated');
}
