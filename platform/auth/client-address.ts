import { BlockList, isIP } from 'node:net';

/** A proxy entry is one address or a CIDR range, e.g. `10.0.0.0/8`. */
export function isProxyEntry(value: string) {
  const [address, bits, extra] = value.split('/');
  if (extra !== undefined || !address || !isIP(address)) return false;
  if (bits === undefined) return true;
  const max = isIP(address) === 4 ? 32 : 128;
  return /^\d{1,3}$/.test(bits) && Number(bits) <= max;
}

function blockList(trusted: string[]) {
  const list = new BlockList();
  for (const entry of trusted.filter(isProxyEntry)) {
    const [address, bits] = entry.split('/') as [string, string | undefined];
    const type = isIP(address) === 4 ? 'ipv4' : 'ipv6';
    if (bits === undefined) list.addAddress(address, type);
    else list.addSubnet(address, Number(bits), type);
  }
  return list;
}

/**
 * The visitor's address for rate limits: the socket peer, or, while that hop is a trusted proxy,
 * the next address its X-Forwarded-For names (read right to left, so a client cannot spoof it).
 */
export function clientAddress(headers: Headers, trusted: string[]) {
  const normalize = (value: string) => value.trim().replace(/^::ffff:(?=\d+\.)/, '');
  const peer = normalize(headers.get('x-courses-peer') ?? '');
  if (!isIP(peer)) throw Error('Socket peer unavailable');
  const proxies = blockList(trusted);
  const isTrusted = (value: string) => proxies.check(value, isIP(value) === 4 ? 'ipv4' : 'ipv6');
  let address = peer;
  for (const hop of (headers.get('x-forwarded-for') ?? '').split(',').reverse()) {
    if (!isTrusted(address)) break;
    const next = normalize(hop);
    if (!isIP(next)) break;
    address = next;
  }
  return address;
}

/** TRUSTED_PROXIES: comma-separated addresses or ranges of the reverse proxies in front of the app. */
export function trustedProxiesFromEnvironment(value = process.env.TRUSTED_PROXIES ?? '') {
  return value
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry && isProxyEntry(entry));
}
