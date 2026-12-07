// Next's Fetch Request has no socket. Replace client-supplied values at the
// Node HTTP boundary, before Next wraps or forwards the request.
const { channel } = require('node:diagnostics_channel');
channel('http.server.request.start').subscribe(({ request }) => {
  request.headers['x-courses-peer'] = request.socket.remoteAddress;
  delete request.headers['x-courses-client'];
});
