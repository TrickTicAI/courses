// A tiny static server for the built site, on a loopback address and an ephemeral port,
// serving dist/ under SITE_BASE the way GitHub Pages does (404.html for missing pages).
import { createServer } from 'node:http';
import { gzipSync } from 'node:zlib';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain',
  '.wasm': 'application/wasm', '.pf_meta': 'application/octet-stream', '.pf_index': 'application/octet-stream',
  '.pf_fragment': 'application/octet-stream', '.pagefind': 'application/octet-stream',
};

export function serve(base = process.env.SITE_BASE || '/tricktic-courses/') {
  base = base.replace(/\/?$/, '/');
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    let file = null;
    if (url.pathname.startsWith(base)) {
      const rel = decodeURIComponent(url.pathname.slice(base.length));
      const full = path.join(dist, rel);
      if (full.startsWith(dist)) {
        if (existsSync(full) && statSync(full).isFile()) file = full;
        else if (existsSync(path.join(full, 'index.html'))) {
          if (!url.pathname.endsWith('/')) {
            res.writeHead(301, { location: url.pathname + '/' }).end();
            return;
          }
          file = path.join(full, 'index.html');
        }
      }
    }
    const status = file ? 200 : 404;
    file ??= path.join(dist, '404.html');
    const type = types[path.extname(file)] ?? 'application/octet-stream';
    let body = readFileSync(file);
    const headers = { 'content-type': type };
    // Compress text like GitHub Pages does, so byte budgets measure what visitors download.
    if (/^(text\/|application\/(json|xml)|image\/svg)/.test(type) && /\bgzip\b/.test(String(req.headers['accept-encoding']))) {
      body = gzipSync(body);
      headers['content-encoding'] = 'gzip';
    }
    res.writeHead(status, headers);
    res.end(body);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ url: `http://127.0.0.1:${port}${base}`, close: () => new Promise((r) => server.close(r)) });
    });
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { url } = await serve();
  console.log(`Serving dist/ at ${url}`);
}
