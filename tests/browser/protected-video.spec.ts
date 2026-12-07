import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import { prepareSchool, signUp, sql } from './course-fixture';
import en from '../../modules/video/messages/en.json' with { type: 'json' };
import he from '../../modules/video/messages/he.json' with { type: 'json' };
import coursesEn from '../../modules/courses/messages/en.json' with { type: 'json' };
import coursesHe from '../../modules/courses/messages/he.json' with { type: 'json' };
for (const locale of ['en', 'he'] as const) {
  test('upload and play a private lesson in ' + locale, async ({ browser }) => {
    test.setTimeout(180000);
    const admin = await browser.newContext();
    const author = await admin.newPage();
    await prepareSchool(author.request);
    const adminId = await signUp(author.request, 'Media author', locale);
    await sql("update users set role='admin' where id=$1", [adminId]);
    const lessonId = randomUUID();
    const title = locale === 'he' ? 'צבע ותנועה' : 'Colour and motion';
    const t = locale === 'he' ? he : en;
    const labels = locale === 'he' ? coursesHe.admin : coursesEn.admin;
    const resp = await author.request.post('/api/admin/courses', {
      data: {
        slug: 'motion-' + randomUUID(),
        status: 'published',
        coverId: null,
        defaultLocale: locale,
        translations: { [locale]: { title, description: '' } },
        sections: [
          {
            id: randomUUID(),
            status: 'published',
            titles: { [locale]: title },
            lessons: [
              {
                id: lessonId,
                status: 'published',
                preview: false,
                translations: { en: { title, blocks: [] }, he: { title, blocks: [] } },
              },
            ],
          },
        ],
      },
    });
    expect(resp.ok(), await resp.text()).toBeTruthy();
    const course = (await resp.json()).id;
    const preferences = await author.request.put('/api/admin/video/course/' + course, {
      data: { watermark: true },
    });
    expect(preferences.ok()).toBe(true);
    await author.goto('/' + locale + '/admin/courses/' + course + '/lessons/' + lessonId);
    await author.getByRole('button', { name: labels.lessonEditor.addBlock }).click();
    await author.getByRole('menuitem', { name: labels.blocks.video, exact: true }).click();
    await author.getByRole('combobox', { name: t.source }).click();
    await author.getByRole('option', { name: t.local }).click();
    const [created] = await Promise.all([
      author.waitForResponse(
        (r) => r.url().endsWith('/api/admin/video/uploads') && r.request().method() === 'POST',
      ),
      author
        .getByLabel(t.upload, { exact: true })
        .setInputFiles('tests/browser/fixtures/lesson.mp4'),
    ]);
    const { id } = await created.json();
    await expect(author.getByText(t.ready, { exact: true })).toBeVisible({ timeout: 90000 });
    await author.getByLabel(t.captions, { exact: true }).setInputFiles({
      name: locale + '.vtt',
      mimeType: 'text/vtt',
      buffer: Buffer.from('WEBVTT\n\n00:00:00.000 --> 00:00:02.000\n' + title + '\n'),
    });
    await expect(author.getByText(locale, { exact: true }).last()).toBeVisible();
    await author.screenshot({
      path: test.info().outputPath('upload-' + locale + '.png'),
      fullPage: true,
    });
    const context = await browser.newContext();
    const learner = await context.newPage();
    const uid = await signUp(learner.request, 'Video learner', locale);
    const path = '/api/video/' + id;
    expect((await learner.request.get(path)).status()).toBe(403);
    await sql("insert into enrolments(user_id,course_id,source) values($1,$2,'media-test')", [
      uid,
      course,
    ]);
    await learner.goto('/' + locale + '/learn/' + lessonId);
    const frame = learner.locator('[data-provider="protected"]');
    await expect(frame.locator('video')).toHaveCount(0);
    await frame.getByRole('button').click();
    const player = frame.locator('video');
    await expect
      .poll(() => player.evaluate((v: HTMLVideoElement) => v.currentTime))
      .toBeGreaterThan(0);
    await expect(player.locator('track[default]')).toHaveAttribute('srclang', locale);
    await learner.screenshot({
      path: test.info().outputPath('playing-' + locale + '.png'),
      fullPage: true,
    });
    const descriptor = await (await learner.request.get(path)).json();
    await expect(frame.getByText(descriptor.watermark, { exact: true })).toBeVisible();
    const signed = descriptor.url;
    // The same learner's session can reopen the asset at its last saved position.
    await learner.request.post(path + '/position', { data: { seconds: 1 } });
    expect((await (await learner.request.get(path)).json()).position).toBe(1);
    const stranger = await browser.newContext();
    expect((await stranger.request.get(signed)).status()).toBe(403);
    await sql('delete from enrolments where user_id=$1 and course_id=$2', [uid, course]);
    expect((await learner.request.get(signed)).status()).toBe(403);
    await sql('update courses_lesson_details set preview=true where lesson_id=$1', [lessonId]);
    const preview = await (await stranger.request.get(path)).json();
    expect((await stranger.request.get(preview.url)).status()).toBe(200);
    // Reuse this suite's disposable account as owner to inspect the browser settings.
    await sql("update users set role='owner' where id=$1", [adminId]);
    await author.goto('/' + locale + '/admin/media');
    await expect(author.getByRole('region', { name: t.s3 })).toBeVisible();
    // Each service is a card; setting one up opens its keys in a dialog.
    await author.getByRole('region', { name: t.s3 }).getByRole('button', { name: t.setUp }).click();
    await expect(author.getByRole('dialog').getByLabel(t.fields.endpoint, { exact: true })).toBeVisible();
    const wcag = await new AxeBuilder({ page: author })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(
      wcag.violations
        .filter((v) => v.impact === 'serious' || v.impact === 'critical')
        .map((v) => v.id),
    ).toEqual([]);
    await author.screenshot({
      path: test.info().outputPath('settings-' + locale + '.png'),
      fullPage: true,
    });
    await Promise.all([admin.close(), context.close(), stranger.close()]);
  });
}
