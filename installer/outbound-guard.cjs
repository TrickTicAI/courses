// Acceptance-test preload for both production Node processes. Allow the installation LAN
// services, replace the anonymous release list, and record any other network destination.
const net = require('node:net');
const dns = require('node:dns');
const { isMainThread } = require('node:worker_threads');
const allowed = new Set(['localhost', '127.0.0.1', '::1', '::', '0.0.0.0', 'postgres']);
const external = (host) => {
  if (host && !allowed.has(host)) {
    console.log('UNEXPECTED_OUTBOUND');
    throw Error('Test blocked external connection');
  }
};
const lookup = dns.lookup;
dns.lookup = function (host, ...args) {
  external(host);
  return lookup.call(this, host, ...args);
};
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const options = Array.isArray(args[0]) ? args[0][0] : args[0];
  external(
    typeof options === 'object' ? options?.host : typeof args[1] === 'string' ? args[1] : null,
  );
  return connect.apply(this, args);
};
const request = globalThis.fetch;
globalThis.fetch = async function (input, options) {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  if (
    url.href === 'https://api.github.com/repos/TrickTicAI/courses/releases?per_page=100'
  ) {
    if (
      (options?.method && options.method !== 'GET') ||
      options?.body ||
      Array.from(new Headers(options?.headers)).length
    ) {
      console.log('UNEXPECTED_OUTBOUND');
      throw Error('Release request included application data');
    }
    console.log('ANONYMOUS_RELEASE_CHECK');
    return Response.json([{ tag_name: 'v99.0.0' }]);
  }
  external(url.hostname);
  return request.call(this, input, options);
};
if (isMainThread) console.log('COURSES_EGRESS_GUARD_READY');
