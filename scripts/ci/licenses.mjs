#!/usr/bin/env node
// Third-party licence check for the production dependencies of every workspace package.
//
// Run from the repository root after `pnpm install --frozen-lockfile`:
//   node scripts/ci/licenses.mjs
//
// It reads `pnpm licenses list --json --prod -r` and fails when a package's licence
// is not compatible with distributing TrickTic Courses under Apache-2.0. An SPDX
// expression passes when every AND term, and at least one OR alternative, is allowed.
// Packages outside the allowlist need an exception below with the exact licence
// string and a reason; a changed licence string fails again.
import { execFileSync } from 'node:child_process';

/** Licences that may be distributed with Apache-2.0 code without further review. */
const ALLOWED = new Set([
  'MIT',
  'ISC',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'Apache-2.0',
  '0BSD',
  'BlueOak-1.0.0',
  'CC0-1.0',
  'Unlicense',
  'Python-2.0',
  'CC-BY-4.0',
  // Weak copyleft: allowed while the files stay unmodified and keep their notices.
  'MPL-2.0',
]);

/**
 * Reviewed packages outside the allowlist. `name` is an exact package name or a
 * RegExp for platform-specific variants; `license` must match pnpm's output exactly.
 */
const EXCEPTIONS = [
  {
    name: 'nodemailer',
    license: 'MIT-0',
    reason: 'MIT No Attribution: MIT without the notice requirement, so it is more permissive than MIT.',
  },
  {
    name: 'pako',
    license: '(MIT AND Zlib)',
    reason: 'Zlib is a permissive licence (keep notices, mark altered versions); pako is used unmodified.',
  },
  {
    name: /^@fontsource-variable\//,
    license: 'OFL-1.1',
    reason:
      'SIL Open Font License fonts may be bundled and embedded with software under any licence; the fonts are not sold on their own and are used unmodified.',
  },
  {
    name: /^@img\/sharp-libvips-/,
    license: 'LGPL-3.0-or-later',
    reason:
      'Prebuilt libvips loaded at runtime by sharp, an optional image dependency of Next.js. It is an unmodified, separately replaceable shared library, which the LGPL permits alongside Apache-2.0 code; its source is published at https://github.com/lovell/sharp-libvips.',
  },
];

function allowed(expression) {
  const tokens = expression.replace(/[()]/g, ' $& ').trim().split(/\s+/);
  let i = 0;
  // or := and ('OR' and)* ; and := atom ('AND' atom)* ; atom := id ['WITH' exception] | '(' or ')'
  const atom = () => {
    const token = tokens[i++];
    if (token === '(') {
      const value = or();
      if (tokens[i++] !== ')') throw new Error('unbalanced parentheses');
      return value;
    }
    if (!token || ['AND', 'OR', 'WITH', ')'].includes(token.toUpperCase())) {
      throw new Error('unexpected ' + (token ?? 'end'));
    }
    // A licence exception (for example LLVM-exception) only adds permissions.
    if (tokens[i]?.toUpperCase() === 'WITH') i += 2;
    return ALLOWED.has(token.replace(/\+$/, ''));
  };
  const and = () => {
    let value = atom();
    while (tokens[i]?.toUpperCase() === 'AND') {
      i++;
      value = atom() && value;
    }
    return value;
  };
  const or = () => {
    let value = and();
    while (tokens[i]?.toUpperCase() === 'OR') {
      i++;
      value = and() || value;
    }
    return value;
  };
  try {
    const value = or();
    return i === tokens.length && value;
  } catch {
    return false;
  }
}

const exceptionFor = (name, license) =>
  EXCEPTIONS.find(
    (e) => (typeof e.name === 'string' ? e.name === name : e.name.test(name)) && e.license === license,
  );

const raw = execFileSync('pnpm', ['licenses', 'list', '--json', '--prod', '-r'], {
  encoding: 'utf8',
  env: { ...process.env, CI: 'true' },
  maxBuffer: 64 * 1024 * 1024,
});
// pnpm prints a JSON object keyed by licence string; each value lists packages as
// {name, versions[], paths[], license, author?, homepage?, description?}.
const byLicense = JSON.parse(raw);

const counts = new Map();
const excepted = [];
const failures = [];
for (const [license, packages] of Object.entries(byLicense)) {
  for (const pkg of packages) {
    const label = `${pkg.name}@${pkg.versions.join(', ')}`;
    if (allowed(license)) {
      counts.set(license, (counts.get(license) ?? 0) + 1);
    } else if (exceptionFor(pkg.name, license)) {
      excepted.push(`${label} (${license})`);
    } else {
      failures.push(`${label}: ${license}`);
    }
  }
}

const total = [...counts.values()].reduce((a, b) => a + b, 0) + excepted.length + failures.length;
console.log(`Production dependency licences: ${total} packages`);
for (const [license, n] of [...counts].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${String(n).padStart(4)}  ${license}`);
}
if (excepted.length) {
  console.log(`Reviewed exceptions (${excepted.length}):`);
  for (const line of excepted) console.log(`  ${line}`);
}
if (failures.length) {
  console.error(`\nLicences not allowed for Apache-2.0 distribution (${failures.length}):`);
  for (const line of failures) console.error(`  ${line}`);
  console.error('\nReplace the dependency, or add a reviewed exception in scripts/ci/licenses.mjs.');
  process.exit(1);
}
console.log('All production dependency licences are allowed.');
