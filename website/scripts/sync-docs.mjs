#!/usr/bin/env node
// Copy the public documentation from the repository into the site before a build.
//
// - docs/**/*.md (except docs/internal) -> src/content/docs/docs/** (route /docs/...)
// - CHANGELOG.md                        -> src/content/docs/changelog.md (route /changelog/)
// - docs/images/screenshots/*.png       -> src/assets/screenshots/ (home page pictures)
// - docs/images/** used by a page       -> src/content/docs/docs/images/** (kept relative)
//
// Each page gets a `title` from its first `# ` heading. Relative links to other public pages
// become site links; links to anything else in the repository (code, CONTRIBUTING.md, ...)
// point at the file on GitHub. Generated files are ignored by git (see website/.gitignore).
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(site, '..');
// clean-copy.sh rewrites this slug for the public repository.
const repoSlug = process.env.SITE_REPO || 'TrickTicAI/courses';
const sourceUrl = `https://github.com/${repoSlug}`;

const outDocs = path.join(site, 'src/content/docs/docs');
const outChangelog = path.join(site, 'src/content/docs/changelog.md');
const outShots = path.join(site, 'src/assets/screenshots');
const outArt = path.join(site, 'src/assets/art');
// The product's 3D clay pictures (platform/ui), used on the home page.
const art = ['book', 'payments', 'globe', 'launch', 'certificate', 'people'];
const excluded = [/^docs\/internal(\/|$)/];

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });

const rel = (file) => path.relative(repo, file).split(path.sep).join('/');
const isPublicDoc = (repoPath) => repoPath.startsWith('docs/') && repoPath.endsWith('.md') && !excluded.some((re) => re.test(repoPath));

/** Site route (no base, trailing slash) for a public page given its repository path. */
function routeFor(repoPath) {
  if (repoPath === 'CHANGELOG.md') return '/changelog/';
  let route = repoPath.replace(/\.md$/, '').toLowerCase();
  route = route.replace(/(^|\/)readme$/, '');
  return `/${route}/`.replace(/\/+/g, '/');
}

function rewriteLink(target, fromRepoPath) {
  if (/^([a-z][a-z0-9+.-]*:|#|\/\/)/i.test(target)) return target;
  const [pathPart, hash = ''] = target.split(/(?=#)/);
  if (!pathPart) return target;
  const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(fromRepoPath), pathPart));
  if (resolved.startsWith('..')) return target;
  const fromRoute = routeFor(fromRepoPath);
  if (isPublicDoc(resolved) || resolved === 'CHANGELOG.md') {
    const to = routeFor(resolved);
    let r = path.posix.relative(fromRoute, to);
    r = r === '' ? './' : `${r}/`;
    return r + hash;
  }
  if (resolved.startsWith('docs/images/') && existsSync(path.join(repo, resolved))) {
    // Images are copied next to the pages and stay relative to the source file.
    return target;
  }
  const full = path.join(repo, resolved);
  const kind = existsSync(full) && statSync(full).isDirectory() ? 'tree' : 'blob';
  return `${sourceUrl}/${kind}/main/${resolved}${hash}`;
}

function convert(markdown, repoPath) {
  let text = markdown.replace(/\r\n/g, '\n');
  let title = path.basename(repoPath, '.md');
  const heading = text.match(/^# (.+)\n+/m);
  if (heading && text.slice(0, heading.index).trim() === '') {
    title = heading[1].trim();
    text = text.slice(heading.index + heading[0].length);
  }
  // Rewrite inline links and images outside fenced code blocks.
  const parts = text.split(/(^```[\s\S]*?^```)/m);
  text = parts
    .map((part, i) =>
      i % 2 === 1
        ? part
        : part
            .replace(/(\]\()([^)\s]+)((?:\s+"[^"]*")?\))/g, (_, a, href, b) => a + rewriteLink(href, repoPath) + b)
            .replace(/^(\[[^\]]+\]:\s*)(\S+)/gm, (_, a, href) => a + rewriteLink(href, repoPath))
            // Raw HTML comments with MDX-like syntax are fine in .md; nothing to do.
    )
    .join('');
  const front = `---\ntitle: ${JSON.stringify(title)}\neditUrl: false\n---\n\n`;
  return front + text;
}

rmSync(outDocs, { recursive: true, force: true });
rmSync(outShots, { recursive: true, force: true });
rmSync(outArt, { recursive: true, force: true });
rmSync(outChangelog, { force: true });

let pages = 0;
const images = new Set();
for (const file of walk(path.join(repo, 'docs'))) {
  const repoPath = rel(file);
  if (!isPublicDoc(repoPath)) continue;
  const source = readFileSync(file, 'utf8');
  for (const m of source.matchAll(/!\[[^\]]*\]\(([^)\s]+)/g)) {
    const img = path.posix.normalize(path.posix.join(path.posix.dirname(repoPath), m[1]));
    if (img.startsWith('docs/images/')) images.add(img);
  }
  const out = path.join(outDocs, path.relative(path.join(repo, 'docs'), file));
  // README.md becomes the directory's index page.
  const target = path.basename(out).toLowerCase() === 'readme.md' ? path.join(path.dirname(out), 'index.md') : out;
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, convert(source, repoPath));
  pages++;
}
for (const img of images) {
  const from = path.join(repo, img);
  if (!existsSync(from)) continue;
  const to = path.join(outDocs, path.relative('docs', img));
  mkdirSync(path.dirname(to), { recursive: true });
  cpSync(from, to);
}

const changelog = path.join(repo, 'CHANGELOG.md');
if (existsSync(changelog)) writeFileSync(outChangelog, convert(readFileSync(changelog, 'utf8'), 'CHANGELOG.md'));

mkdirSync(outShots, { recursive: true });
const shotsDir = path.join(repo, 'docs/images/screenshots');
const shots = existsSync(shotsDir) ? readdirSync(shotsDir).filter((f) => /\.(png|jpe?g|webp)$/i.test(f)) : [];
for (const f of shots) cpSync(path.join(shotsDir, f), path.join(outShots, f));

mkdirSync(outArt, { recursive: true });
for (const name of art) cpSync(path.join(repo, 'platform/ui/src/art', `${name}.webp`), path.join(outArt, `${name}.webp`));

console.log(`sync-docs: ${pages} pages, ${images.size} images, ${shots.length} screenshots, changelog ${existsSync(changelog) ? 'yes' : 'no'}`);
