import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { bootstrap } from './bootstrap';
const key = () => hkdfSync('sha256', bootstrap().SECRET_KEY, 'courses', 'settings:v1', 32);
export function seal(name: string, value: unknown) {
  const iv = randomBytes(12),
    cipher = createCipheriv('aes-256-gcm', key(), iv, { authTagLength: 16 });
  cipher.setAAD(Buffer.from(name));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((b) => b.toString('base64url')).join('.');
}
export function unseal(name: string, value: string): unknown {
  const parts = value.split('.');
  if (parts.length !== 3) throw Error('Malformed sealed value');
  const [iv, tag, data] = parts.map((s) => Buffer.from(s, 'base64url'));
  // Accept only the full 128-bit tag; GCM would otherwise verify a truncated one.
  if (iv.length !== 12 || tag.length !== 16) throw Error('Malformed sealed value');
  const cipher = createDecipheriv('aes-256-gcm', key(), iv, { authTagLength: 16 });
  cipher.setAAD(Buffer.from(name));
  cipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([cipher.update(data), cipher.final()]).toString());
}
