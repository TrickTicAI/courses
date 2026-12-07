import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import { test, expect, type APIRequestContext, type BrowserContext } from '@playwright/test';
import { hashPassword } from 'better-auth/crypto';
import pg from 'pg';
import teachingEn from '../../modules/learning/messages/en.json' with { type: 'json' };
import teachingHe from '../../modules/learning/messages/he.json' with { type: 'json' };
import coursesEn from '../../modules/courses/messages/en.json' with { type: 'json' };
import coursesHe from '../../modules/courses/messages/he.json' with { type: 'json' };

const uuid = () => randomUUID();
/** Seed only identities. The app manages every grant, teaching rule, submission and review. */
async function signIn(
  context: BrowserContext,
  role: 'admin' | 'instructor' | 'learner',
  locale: 'en' | 'he',
) {
  const id = uuid(),
    email = id + '@example.test',
    password = uuid();
  const pool = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await pool.connect();
  try {
    await pool.query('BEGIN');
    await pool.query(
      'INSERT INTO users(id,name,email,email_verified,role) VALUES ($1,$2,$3,true,$4)',
      [id, role, email, role],
    );
    await pool.query(
      "INSERT INTO accounts(id,user_id,account_id,provider_id,password) VALUES ($1,$2,$2,'credential',$3)",
      [uuid(), id, await hashPassword(password)],
    );
    await pool.query('COMMIT');
  } finally {
    await pool.end();
  }
  await expect(async () => {
    const res = await context.request.post('/api/accounts/sign-in', {
      data: { email, password, locale },
    });
    expect(res.status(), await res.text()).toBe(200);
  }).toPass({ timeout: 60_000 });
  return { id, email };
}
async function post(request: APIRequestContext, path: string, data: unknown) {
  const response = await request.post('/api/' + path, { data });
  expect(response.ok(), path + ' ' + (await response.text())).toBe(true);
  return response.json();
}
for (const locale of ['en', 'he'] as const) {
  test(
    'scheduled studio assignment reviewed by its instructor in ' + locale,
    async ({ browser }, info) => {
      test.setTimeout(180_000);
      const url = info.project.use.baseURL;
      const t = locale === 'he' ? teachingHe : teachingEn,
        c = locale === 'he' ? coursesHe : coursesEn;
      const viewport = locale === 'he' ? { width: 390, height: 844 } : { width: 1280, height: 850 };
      const [admin, instructor, student] = await Promise.all(
        [1, 2, 3].map(() => browser.newContext({ baseURL: url, viewport, locale })),
      );
      try {
        await signIn(admin, 'admin', locale);
        const staff = await signIn(instructor, 'instructor', locale),
          person = await signIn(student, 'learner', locale);
        const intro = uuid(),
          project = uuid(),
          section = uuid(),
          slug = 'studio-' + uuid();
        const title = locale === 'en' ? 'Paper studio' : 'הסטודיו לנייר',
          first = locale === 'en' ? 'Materials' : 'חומרים',
          last = locale === 'en' ? 'Fold a model' : 'קיפול דגם';
        const prompt =
          locale === 'en'
            ? 'Describe your model and attach the sketch.'
            : 'תארו את הדגם וצרפו את הסקיצה.';
        const course = await post(admin.request, 'admin/courses', {
          slug,
          status: 'published',
          coverId: null,
          defaultLocale: locale,
          translations: { [locale]: { title, description: title } },
          sections: [
            {
              id: section,
              status: 'published',
              titles: { [locale]: title },
              lessons: [
                [intro, first],
                [project, last],
              ].map(([id, name]) => ({
                id,
                status: 'published',
                preview: false,
                translations: {
                  [locale]: { title: name, blocks: [{ type: 'paragraph', text: name }] },
                },
              })),
            },
          ],
        });
        await post(admin.request, 'admin/learning/instructor', {
          courseId: course.id,
          userId: staff.id,
          assigned: true,
        });
        await post(admin.request, 'admin/billing/access/grant', {
          courseId: course.id,
          email: person.email,
          locale,
        });
        await post(instructor.request, 'assignments/task', {
          lessonId: project,
          task: { prompt, required: true },
        });
        const schedule = (date: string) =>
          post(instructor.request, 'release-rules/save', {
            courseId: course.id,
            rule: {
              target: 'lesson',
              targetId: project,
              opensAt: date,
              afterDays: null,
              requiredLessons: [intro],
              requiredQuiz: null,
            },
          });
        await schedule('2090-01-01T00:00:00.000Z');
        const page = await student.newPage();
        await page.goto(`/${locale}/learn/${project}`);
        await expect(page.getByRole('heading', { name: t.locked })).toBeVisible();
        await expect(page.getByText(/2090/)).toBeVisible();
        await expect(page.getByText(first, { exact: false }).last()).toBeVisible();
        await expect(page.getByText(prompt)).toHaveCount(0);
        await page.screenshot({
          path: info.outputPath('locked-' + locale + '.png'),
          fullPage: true,
          style: 'nextjs-portal { display: none }',
        });
        await schedule('2020-01-01T00:00:00.000Z');
        await page.goto(`/${locale}/learn/${intro}`);
        await page.getByRole('button', { name: c.lesson.complete, exact: true }).click();
        await expect(page.getByText(prompt)).toBeVisible();
        const answer = locale === 'en' ? 'I folded a paper bird.' : 'קיפלתי ציפור מנייר.';
        await page.getByLabel(t.answer, { exact: true }).fill(answer);
        await page
          .getByLabel(t.files, { exact: true })
          .setInputFiles({
            name: 'sketch.txt',
            mimeType: 'text/plain',
            buffer: Buffer.from(answer),
          });
        await page.getByRole('button', { name: t.submit, exact: true }).click();
        await expect(page.getByText(t.pending, { exact: true })).toBeVisible();
        await page.getByRole('button', { name: c.lesson.complete, exact: true }).click();
        await expect(page.getByText(c.lesson.completed, { exact: true }).first()).toBeVisible();
        const review = await instructor.newPage();
        await review.goto(`/${locale}/admin/teaching/${course.id}?tab=queue`);
        await review.getByRole('button', { name: t.reviewLesson }).click();
        const sheet = review.getByRole('dialog');
        await expect(sheet.getByText(answer)).toBeVisible();
        await expect(sheet.getByRole('link', { name: 'sketch.txt' })).toBeVisible();
        const feedback =
          locale === 'en' ? 'The folds hold their shape.' : 'הקפלים שומרים על הצורה.';
        await sheet.getByLabel(t.feedback, { exact: true }).fill(feedback);
        await sheet.getByLabel(t.score, { exact: true }).fill('94');
        expect(
          (
            await new AxeBuilder({ page: review })
              .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
              .analyze()
          ).violations.map((v) => v.id),
        ).toEqual([]);
        await review.screenshot({
          path: info.outputPath('instructor-' + locale + '.png'),
          fullPage: true,
          style: 'nextjs-portal { display: none }',
        });
        await review.getByRole('button', { name: t.assess, exact: true }).click();
        await expect(review.getByRole('button', { name: t.assess, exact: true })).toHaveCount(0);
        await review.goto(`/${locale}/admin/teaching/${course.id}?tab=queue&view=reviewed`);
        await expect(review.getByText(feedback, { exact: false })).toBeVisible();
        await expect(review.getByText(t.passed, { exact: true })).toBeVisible();
        await page.reload();
        await expect(page.getByText(feedback, { exact: false })).toBeVisible();
        await expect(page.getByRole('button', { name: t.submit })).toHaveCount(0);
        expect(await (await student.request.get('/api/courses/certificates')).json()).toMatchObject(
          [{ courseId: course.id }],
        );
        await expect(page.locator('html')).toHaveAttribute('dir', locale === 'he' ? 'rtl' : 'ltr');
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        ).toBe(true);
        expect(
          (
            await new AxeBuilder({ page })
              .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
              .analyze()
          ).violations.map((v) => v.id),
        ).toEqual([]);
        await page.screenshot({
          path: info.outputPath('learner-' + locale + '.png'),
          fullPage: true,
          style: 'nextjs-portal { display: none }',
        });
      } finally {
        await Promise.all([admin.close(), student.close(), instructor.close()]);
      }
    },
  );
}
