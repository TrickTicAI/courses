import { z } from '@hono/zod-openapi';
import { inArray } from 'drizzle-orm';
import { administrative, audit, inviteImportedLearner, locale } from '../../accounts';
import { grantCourseAccess } from '../../courses';
import { courses, user } from '../../../platform/db/schema';
import { getSetting } from '../../../platform/settings';

export const csvInput = z.object({
  csv: z.string().max(512_000),
  locale,
  delivery: z.enum(['link', 'email']),
  dryRun: z.boolean(),
});
const reason = z.enum([
  'header',
  'columns',
  'quoting',
  'email',
  'course',
  'blocked',
  'limit',
  'empty',
  'smtp',
]);
type Problem = { row: number; code: z.infer<typeof reason> };
export const csvResult = z.object({
  count: z.int(),
  applied: z.boolean(),
  problems: z.array(z.object({ row: z.int(), code: reason })),
  links: z.array(z.object({ email: z.email(), url: z.url() })),
});

/** The two columns contain an address and a course slug, neither of which can contain a newline. */
export function readLearners(csv: string) {
  const problems: Problem[] = [];
  const rows: { row: number; email: string; slug: string }[] = [];
  const lines = csv.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
  const columns = (line: string) => {
    const cells = line.split(',').map((cell) => cell.trim());
    if (cells.some((cell) => cell.includes('"') && !/^"[^"]*"$/.test(cell))) return null;
    return cells.map((cell) => cell.replace(/^"([^"]*)"$/, '$1'));
  };
  if (columns(lines[0])?.join(',').toLowerCase() !== 'email,course')
    problems.push({ row: 1, code: 'header' });
  for (const [index, line] of lines.slice(1).entries()) {
    if (!line.trim()) continue;
    const row = index + 2;
    const cells = columns(line);
    if (!cells) {
      problems.push({ row, code: 'quoting' });
      continue;
    }
    if (cells.length !== 2) problems.push({ row, code: 'columns' });
    const email = cells[0].toLowerCase();
    const slug = cells[1] ?? '';
    if (!z.email().max(254).safeParse(email).success) problems.push({ row, code: 'email' });
    rows.push({ row, email, slug });
  }
  if (rows.length > 1000) problems.push({ row: 1, code: 'limit' });
  if (!rows.length) problems.push({ row: 1, code: 'empty' });
  return { rows, problems };
}

export function importLearners(headers: Headers, input: z.infer<typeof csvInput>) {
  return administrative(headers, false, async (tx, actor) => {
    const { rows, problems } = readLearners(input.csv);
    const emails = [...new Set(rows.map((r) => r.email))];
    const slugs = [...new Set(rows.map((r) => r.slug).filter(Boolean))];
    const knownCourses = await tx
      .select({ slug: courses.slug, id: courses.id })
      .from(courses)
      .where(inArray(courses.slug, slugs))
      .orderBy(courses.id)
      .for('share');
    const people = await tx
      .select({ email: user.email, id: user.id, banned: user.banned, role: user.role })
      .from(user)
      .where(inArray(user.email, emails))
      .orderBy(user.id)
      .for('share');
    const accounts = new Map(people.map((p) => [p.email, p]));
    const catalogue = new Map(knownCourses.map((c) => [c.slug, c.id]));
    const groups = new Map<string, Set<string>>();
    for (const row of rows) {
      const person = accounts.get(row.email);
      if (person && (person.banned || person.role !== 'learner'))
        problems.push({ row: row.row, code: 'blocked' });
      const ids = groups.get(row.email) ?? new Set<string>();
      if (row.slug) {
        const id = catalogue.get(row.slug);
        if (id) ids.add(id);
        else problems.push({ row: row.row, code: 'course' });
      }
      groups.set(row.email, ids);
    }
    if (
      input.delivery === 'email' &&
      emails.some((email) => !accounts.has(email)) &&
      !(await getSetting('email.smtp', tx))
    )
      problems.push({ row: 1, code: 'smtp' });
    const links: { email: string; url: string }[] = [];
    if (problems.length || input.dryRun)
      return { count: groups.size, applied: false, problems, links };
    for (const [email, ids] of groups) {
      const person = accounts.get(email);
      if (person) {
        for (const courseId of [...ids].sort())
          await grantCourseAccess(tx, {
            userId: person.id,
            courseId,
            source: 'csv-import',
            locale: input.locale,
          });
      } else {
        const url = await inviteImportedLearner(
          tx,
          actor.id,
          email,
          [...ids],
          input.locale,
          input.delivery === 'email',
        );
        if (url) links.push({ email, url });
      }
    }
    await audit(tx, actor.id, 'import-export.learners', String(groups.size));
    return { count: groups.size, applied: true, problems: [], links };
  });
}
