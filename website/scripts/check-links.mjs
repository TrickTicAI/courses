#!/usr/bin/env node
// Check every link in the built site (dist/) without a network:
// - internal links (relative, root-relative or on SITE_URL+SITE_BASE) must resolve to a built
//   file, and a #fragment must match an id on the target page;
// - external links are listed in dist-reports/external-links.txt for review, not fetched.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(site, 'dist');
const origin = new URL(process.env.SITE_URL || 'https://trickticai.github.io').origin;
const base = (process.env.SITE_BASE || '/tricktic-courses/').replace(/\/?$/, '/');

const walk = (dir) =>
  readdirSync(dir).flatMap((n) => {
    const f = path.join(dir, n);
    return statSync(f).isDirectory() ? walk(f) : [f];
  });

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const idCache = new Map();
function idsOf(file) {
  if (!idCache.has(file)) {
    const html = readFileSync(file, 'utf8');
    idCache.set(file, new Set([...html.matchAll(/\s(?:id|name)="([^"]+)"/g)].map((m) => decode(m[1]))));
  }
  return idCache.get(file);
}

function fileFor(pathname) {
  if (!pathname.startsWith(base)) return null;
  const rel = decodeURIComponent(pathname.slice(base.length));
  const candidates = rel === '' || rel.endsWith('/') ? [path.join(dist, rel, 'index.html')] : [path.join(dist, rel), path.join(dist, rel, 'index.html')];
  // GitHub Pages serves 404.html for /404/ (its canonical address).
  if (/(^|\/)404\/$/.test(rel)) candidates.push(path.join(dist, rel.slice(0, -1) + '.html'));
  return candidates.find((c) => existsSync(c) && statSync(c).isFile()) ?? null;
}

const pages = walk(dist).filter((f) => f.endsWith('.html'));
const broken = [];
const external = new Map();
let checked = 0;
for (const page of pages) {
  const html = readFileSync(page, 'utf8');
  const pageUrl = new URL(base + path.relative(dist, page).split(path.sep).join('/').replace(/index\.html$/, ''), origin);
  const refs = [];
  for (const m of html.matchAll(/<(a|link|img|script|source|iframe)\b[^>]*>/gi)) {
    const tag = m[0];
    // Starlight builds one 404 page; its hreflang alternates name locale 404s that do not exist.
    if (page.endsWith(`${path.sep}404.html`) && /rel="alternate"/.test(tag)) continue;
    for (const a of tag.matchAll(/\s(href|src|srcset)="([^"]*)"/gi)) {
      const value = decode(a[2]);
      if (a[1].toLowerCase() === 'srcset') refs.push(...value.split(',').map((s) => s.trim().split(/\s+/)[0]).filter(Boolean));
      else refs.push(value);
    }
  }
  for (const ref of refs) {
    if (!ref || /^(mailto|tel|data|javascript):/i.test(ref)) continue;
    let url;
    try {
      url = new URL(ref, pageUrl);
    } catch {
      broken.push(`${path.relative(dist, page)}: unparsable ${ref}`);
      continue;
    }
    const internal = url.origin === origin && (url.pathname.startsWith(base) || url.pathname === base.slice(0, -1));
    if (!internal) {
      if (/^https?:$/.test(url.protocol)) {
        const key = url.href.split('#')[0];
        external.set(key, (external.get(key) ?? 0) + 1);
      }
      continue;
    }
    checked++;
    const target = fileFor(url.pathname === base.slice(0, -1) ? base : url.pathname);
    if (!target) {
      broken.push(`${path.relative(dist, page)}: ${ref} -> ${url.pathname} is missing`);
      continue;
    }
    const frag = url.hash ? decodeURIComponent(url.hash.slice(1)) : '';
    if (frag && frag !== 'top' && frag !== '_top' && target.endsWith('.html') && !idsOf(target).has(frag)) {
      broken.push(`${path.relative(dist, page)}: ${ref} -> no #${frag} on ${path.relative(dist, target)}`);
    }
  }
}

const reports = path.join(site, 'dist-reports');
mkdirSync(reports, { recursive: true });
const list = [...external.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([u, n]) => `${u}\t${n}`);
writeFileSync(path.join(reports, 'external-links.txt'), list.join('\n') + '\n');

console.log(`links: ${pages.length} pages, ${checked} internal links checked, ${broken.length} broken; ${external.size} external links listed in dist-reports/external-links.txt (not fetched)`);
if (broken.length) {
  for (const b of [...new Set(broken)].slice(0, 200)) console.error(`  broken: ${b}`);
  process.exit(1);
}
