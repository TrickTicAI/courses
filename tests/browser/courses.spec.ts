import { test, expect as baseExpect, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { origin, prepareSchool, signUp, sql } from './course-fixture';
import en from '../../modules/courses/messages/en.json' with { type: 'json' };
import he from '../../modules/courses/messages/he.json' with { type: 'json' };

const pages: Page[] = [];
test.afterEach(async ({}, info) => {
  // On failure, say where each browser was and what it showed: CI keeps no traces.
  if (info.status !== info.expectedStatus)
    for (const page of pages.splice(0))
      console.log('Page', page.url(), '\n', (await page.locator('body').innerText().catch(() => '')).slice(0, 3000));
  pages.length = 0;
});

// Navigations compile routes on first use in development; production answers at once.
const expect = baseExpect.configure({ timeout: 30_000 });

const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(name + '.png'), fullPage: true });

for (const [locale, t] of Object.entries({ en, he })) {
  const c = t;
  test('admin builds a course with a quiz; a learner completes it and gets the certificate in ' + locale, async ({ browser }) => {
    test.setTimeout(180_000);
    const run = randomUUID().slice(0, 8);
    const slug = 'journey-' + locale + '-' + run;
    const courseTitle = (locale === 'he' ? 'יסודות העיצוב ' : 'Design basics ') + run;
    const lessons = locale === 'he' ? ['ברוכים הבאים', 'סיכום'] : ['Welcome', 'Wrap up'];

    // The author.
    const authorContext = await browser.newContext();
    const author = await authorContext.newPage();
    pages.push(author);
    await prepareSchool(author.request);
    const authorId = await signUp(author.request, 'Course Author', locale);
    await sql("update users set role = 'admin' where id = $1", [authorId]);
    await author.goto(`/${locale}/admin/courses`);
    await expect(author.locator('html')).toHaveAttribute('dir', locale === 'he' ? 'rtl' : 'ltr');
    await author.getByRole('button', { name: c.admin.courses.new }).first().click();
    await author.getByLabel(c.admin.create.name, { exact: true }).fill(courseTitle);
    await author.getByLabel(c.admin.create.slug, { exact: true }).fill(slug);
    await author.getByRole('radio', { name: c.admin.languages[locale as 'en' | 'he'], exact: true }).click();
    await author.getByRole('button', { name: c.admin.create.submit }).click();
    await author.waitForURL(/\/admin\/courses\/[0-9a-f-]{36}$/);
    const courseId = author.url().split('/').pop()!;

    await author.getByPlaceholder(c.admin.curriculum.sectionName).fill(locale === 'he' ? 'פתיחה' : 'Getting started');
    await author.getByRole('button', { name: c.admin.curriculum.addSection }).click();
    for (const title of lessons) {
      await author.getByPlaceholder(c.admin.curriculum.lessonName).fill(title);
      await author.getByRole('button', { name: c.admin.curriculum.addLesson }).click();
      await expect(author.getByRole('link', { name: title })).toBeVisible();
    }

    // Write the first lesson; it saves by itself.
    await author.getByRole('link', { name: lessons[0] }).click();
    await author.getByRole('button', { name: c.admin.lessonEditor.addBlock }).click();
    await author.getByRole('menuitem', { name: c.admin.blocks.paragraph }).click();
    await author.getByRole('textbox', { name: c.admin.blocks.text, exact: true }).fill(locale === 'he' ? 'בשיעור הזה נכיר את הכלים.' : 'In this lesson we meet the tools.');
    await expect(author.getByText(c.admin.lessonEditor.saved)).toBeVisible({ timeout: 20_000 });
    await author.getByRole('tab', { name: c.admin.lessonEditor.preview }).click();
    await expect(author.getByText(locale === 'he' ? 'בשיעור הזה נכיר את הכלים.' : 'In this lesson we meet the tools.')).toBeVisible();
    const body = author.locator('[data-slot="prose"]');
    const writtenLanguage = await body.getAttribute('lang');
    const otherLanguage = writtenLanguage === 'en' ? 'he' : 'en';
    await chooseLanguage(author, c.admin.language, c.admin.languages[otherLanguage]);
    await expect(body).toHaveAttribute('lang', writtenLanguage!);
    await expect(body).toContainText(locale === 'he' ? 'בשיעור הזה נכיר את הכלים.' : 'In this lesson we meet the tools.');
    await author.getByRole('tab', { name: c.admin.lessonEditor.write, exact: true }).click();
    await author.getByRole('button', { name: c.admin.lessonEditor.translate.replace('{language}', c.admin.languages[otherLanguage]) }).click();
    await author.getByRole('tab', { name: c.admin.lessonEditor.preview }).click();
    await expect(body).toHaveAttribute('lang', writtenLanguage!);
    const translatedTitle = otherLanguage === 'he' ? 'שיעור פתיחה' : 'Opening lesson';
    // The title is written on the writing surface; the preview shows it as the learner will.
    await author.getByRole('tab', { name: c.admin.lessonEditor.write, exact: true }).click();
    const [titleSave] = await Promise.all([
      author.waitForResponse((r) => r.request().method() === 'PUT' && new URL(r.url()).pathname === '/api/admin/courses/' + courseId),
      author.getByLabel(c.admin.lessonEditor.titleLabel, { exact: true }).fill(translatedTitle),
    ]);
    expect(titleSave.ok()).toBeTruthy();
    await author.getByRole('tab', { name: c.admin.lessonEditor.preview }).click();
    await expect(author.getByRole('heading', { name: translatedTitle })).toHaveAttribute('lang', otherLanguage);
    await expect(body).toHaveAttribute('lang', writtenLanguage!);
    await shot(author, 'lesson-editor-' + locale);

    // A final quiz for the whole course.
    await author.goto(`/${locale}/admin/courses/${courseId}?tab=quizzes`);
    await author.getByRole('button', { name: c.admin.quizzes.new }).click();
    await author.getByLabel(c.admin.quizzes.titleLabel, { exact: true }).fill(locale === 'he' ? 'בוחן מסכם' : 'Final check');
    await author.getByLabel(c.admin.quizzes.prompt, { exact: true }).fill(locale === 'he' ? 'כמה צבעים בפלטה?' : 'How many colours in the palette?');
    await author.getByRole('textbox', { name: c.admin.quizzes.option.replace('{n}', '1') }).fill('3');
    await author.getByRole('textbox', { name: c.admin.quizzes.option.replace('{n}', '2') }).fill('5');
    await author.getByRole('radio', { name: `${c.admin.quizzes.correct}: ${c.admin.quizzes.option.replace('{n}', '2')}` }).click();
    await author.getByRole('button', { name: c.admin.save, exact: true }).click();
    await expect(author.getByText(c.admin.quizzes.saved)).toBeVisible();
    await shot(author, 'quizzes-' + locale);

    await author.getByRole('button', { name: c.admin.editor.publish }).click();
    await expect(author.getByText(c.admin.editor.published)).toBeVisible();
    await shot(author, 'course-editor-' + locale);

    const curriculumPath = '/api/admin/courses/' + courseId;
    const curriculum = await (await author.request.get(curriculumPath)).json();
    const [intro, locked] = curriculum.sections[0].lessons;
    expect(intro.translations[otherLanguage]).toEqual({ title: translatedTitle });
    intro.preview = true;
    const saved = await author.request.put(curriculumPath, { data: curriculum, headers: { origin: origin() } });
    expect(saved.ok(), await saved.text()).toBeTruthy();
    const visitor = await browser.newPage();
    await visitor.goto(`/${otherLanguage}/learn/${intro.id}`);
    await expect(visitor.getByRole('heading', { name: translatedTitle })).toHaveAttribute('lang', otherLanguage);
    await expect(visitor.locator('[data-slot="prose"]')).toHaveAttribute('lang', writtenLanguage!);
    await visitor.goto(`/${locale}/learn/${intro.id}`);
    await expect(visitor.getByRole('heading', { name: lessons[0] })).toBeVisible();
    await expect(visitor.getByRole('link', { name: lessons[1], exact: true })).toBeDisabled();
    await expect(visitor.locator(`a[href="/${locale}/learn/${locked.id}"]`)).toHaveCount(0);
    await visitor.goto(`/${locale}/my-courses?status=assessment`);
    await expect(visitor).toHaveURL((url) =>
      url.pathname === `/${locale}/sign-in` && url.searchParams.get('next') === `/${locale}/my-courses?status=assessment`);
    await visitor.close();

    // The learner, with access granted the way the billing module grants it.
    const learnerContext = await browser.newContext();
    const learner = await learnerContext.newPage();
    if (locale === 'he') await learner.setViewportSize({ width: 390, height: 844 });
    pages.push(learner);
    const learnerId = await signUp(learner.request, locale === 'he' ? 'נועה לומדת' : 'Noa Learner', locale);
    await sql("insert into enrolments (user_id, course_id, source) values ($1, $2, 'browser-test')", [learnerId, courseId]);

    await learner.goto(`/${locale}/courses?q=${encodeURIComponent(courseTitle)}`);
    await learner.getByRole('link', { name: courseTitle }).click();
    await expect(learner.getByRole('heading', { level: 1, name: courseTitle })).toBeVisible();
    // A lesson row is named by its title, then its kind (video, reading or quiz).
    await expect(learner.getByRole('link', { name: new RegExp(`^${lessons[1]} `) })).toBeVisible();
    await shot(learner, 'course-page-' + locale);

    await learner.goto(`/${locale}/my-courses`);
    if (locale === 'he') {
      // On a phone the five filters do not fit: they open from one menu button.
      await learner.getByRole('button', { name: `${c.mine.filterLabel}: ${c.mine.all}` }).click();
      await learner.getByRole('menuitem', { name: c.mine.notStarted }).click();
      await expect(learner.getByRole('button', { name: `${c.mine.filterLabel}: ${c.mine.notStarted}` })).toBeVisible();
    } else {
      await learner.getByRole('link', { name: c.mine.notStarted, exact: true }).click();
      await expect(learner.getByRole('link', { name: c.mine.notStarted })).toHaveAttribute('aria-current', 'page');
    }
    await shot(learner, 'library-' + locale);
    await learner.getByRole('link', { name: courseTitle }).click();
    await expect(learner.getByRole('heading', { level: 1, name: lessons[0] })).toBeVisible();
    await shot(learner, 'lesson-' + locale);
    await learner.getByRole('button', { name: c.lesson.completeNext }).click();
    await expect(learner.getByRole('heading', { level: 1, name: lessons[1] })).toBeVisible();
    // A toast from lesson one can still be visible. Wait for this lesson's committed write.
    const [completion] = await Promise.all([
      learner.waitForResponse((response) =>
        new URL(response.url()).pathname === `/api/courses/lessons/${locked.id}/progress` &&
        response.request().method() === 'POST' && response.request().postDataJSON()?.complete === true),
      learner.getByRole('button', { name: c.lesson.complete }).click(),
    ]);
    expect(completion.ok()).toBeTruthy();
    expect(await completion.json()).toMatchObject({ completed: true, course: { completedLessons: 2, completed: false } });
    await learner.goto(`/${locale}/dashboard`);
    await expect(learner.getByRole('heading', { name: courseTitle })).toBeVisible();
    await shot(learner, 'dashboard-' + locale);
    await learner.getByRole('link', { name: c.mine.takeFinalQuiz }).click();

    await learner.getByRole('radio', { name: '5' }).click();
    await learner.getByRole('button', { name: c.quiz.submit }).click();
    await expect(learner.getByText(c.quiz.passed.replace('{score}', '100'))).toBeVisible();
    await expect(learner.getByText(c.lesson.courseDone)).toBeVisible();
    await shot(learner, 'final-quiz-' + locale);

    await learner.goto(`/${locale}/certificates`);
    const download = learner.getByRole('link', { name: c.certificates.download });
    const pdf = await learner.request.get((await download.getAttribute('href'))!);
    expect(pdf.headers()['content-type']).toBe('application/pdf');
    expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');
    await shot(learner, 'certificates-' + locale);

    await learner.getByRole('link', { name: c.certificates.verify }).click();
    await expect(learner.getByText(c.verifyPage.valid)).toBeVisible();
    await expect(learner.getByRole('heading', { level: 1, name: courseTitle })).toBeVisible();

    const notices = await learner.request.get(`/api/courses/notifications?locale=${locale}`);
    expect((await notices.json()).items.map((n: { type: string }) => n.type)).toContain('certificate');

    pages.length = 0;
    await authorContext.close();
    await learnerContext.close();
  });
}

/** The lesson editor picks its language from one dropdown; each option names the language first, then its state. */
async function chooseLanguage(page: Page, list: string, language: string) {
  await page.getByRole('combobox', { name: list, exact: true }).click();
  await page.getByRole('option', { name: new RegExp(`^${language}`) }).click();
}
