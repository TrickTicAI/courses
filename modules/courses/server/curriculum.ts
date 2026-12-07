import { scheduleCourse } from '../../release-rules';
import { discardObject } from '../../storage';
import { verifyReferences, releaseVideos } from '../../video';
import { and, asc, eq, inArray, max, sql } from 'drizzle-orm';
import { db, type Transaction } from '../../../platform/db';
import { courses, sections, lessons, mediaAssets, orders } from '../../../platform/db/schema';
import { courseDetails, sectionDetails, lessonDetails, files, certificates } from '../db/schema';
import { variantKeys } from './image-keys';
import { lockCourse, reject, requireValue, readSnapshot, type Reader } from './common';
import {
  localized,
  courseText,
  lessonText,
  resolveVideo,
  type CourseInput,
  type Curriculum,
  type Locale,
  type Block,
} from './content';

export async function readCurriculum(reader: Reader, courseId: string): Promise<Curriculum> {
  const [row] = await reader
    .select({ base: courses, details: courseDetails })
    .from(courses)
    .leftJoin(courseDetails, eq(courses.id, courseDetails.courseId))
    .where(eq(courses.id, courseId));
  const { base, details } = requireValue(row);
  const sectionRows = await reader
    .select({ base: sections, details: sectionDetails })
    .from(sections)
    .leftJoin(sectionDetails, eq(sections.id, sectionDetails.sectionId))
    .where(eq(sections.courseId, courseId))
    .orderBy(sections.position);
  const lessonRows = await reader
    .select({ base: lessons, details: lessonDetails })
    .from(lessons)
    .innerJoin(sections, eq(sections.id, lessons.sectionId))
    .leftJoin(lessonDetails, eq(lessons.id, lessonDetails.lessonId))
    .where(eq(sections.courseId, courseId))
    .orderBy(lessons.position);
  return {
    id: base.id,
    slug: base.slug,
    status: base.status,
    coverId: base.coverId,
    defaultLocale: details?.defaultLocale ?? 'en',
    revision: details?.revision ?? 1,
    translations: details?.translations ?? { en: { title: base.title, description: '' } },
    sections: sectionRows.map(({ base: s, details: d }) => ({
      id: s.id,
      titles: d?.titles ?? { en: s.title },
      status: d?.status ?? 'draft',
      lessons: lessonRows
        .filter(({ base: l }) => l.sectionId === s.id)
        .map(({ base: l, details: m }) => ({
          id: l.id,
          status: m?.status ?? 'draft',
          preview: m?.preview ?? false,
          translations: m?.translations ?? { en: { title: l.title, blocks: [] } },
        })),
    })),
  };
}
export function publicSections(tree: Curriculum) {
  return tree.sections
    .filter((s) => s.status === 'published')
    .map((s) => ({ ...s, lessons: s.lessons.filter((l) => l.status === 'published') }));
}
export function summarize(tree: Curriculum, lang: Locale) {
  const copy = courseText(tree.translations, lang, tree.defaultLocale);
  return {
    id: tree.id,
    slug: tree.slug,
    ...copy,
    coverId: tree.coverId,
    sections: publicSections(tree).map((s) => ({
      id: s.id,
      title: localized(s.titles, lang, tree.defaultLocale)!,
      lessons: s.lessons.map((l) => ({
        id: l.id,
        title: lessonText(l.translations, lang, tree.defaultLocale).title,
        preview: l.preview,
      })),
    })),
  };
}
export async function listCourses(lang: Locale, admin: boolean, search = '') {
  const rows = await db()
    .select({
      id: courses.id,
      slug: courses.slug,
      title: courses.title,
      status: courses.status,
      coverId: courses.coverId,
      translations: courseDetails.translations,
      defaultLocale: courseDetails.defaultLocale,
      revision: courseDetails.revision,
    })
    .from(courses)
    .leftJoin(courseDetails, eq(courseDetails.courseId, courses.id))
    .where(admin ? undefined : eq(courses.status, 'published'))
    .orderBy(asc(courseDetails.position), asc(courses.createdAt), asc(courses.id));
  const query = search.trim().toLocaleLowerCase();
  return rows
    .map((r) => {
      const copy = r.translations
        ? courseText(r.translations, lang, r.defaultLocale ?? 'en')
        : undefined;
      return {
        id: r.id,
        slug: r.slug,
        status: r.status,
        title: copy?.title ?? r.title,
        description: copy?.description ?? '',
        coverId: r.coverId,
        revision: r.revision ?? 1,
      };
    })
    .filter((r) => (r.title + ' ' + r.description).toLocaleLowerCase().includes(query));
}
export function readPublished(courseId: string, reader?: Reader): Promise<Curriculum> {
  const read = async (source: Reader) => {
    const tree = await readCurriculum(source, courseId);
    if (tree.status !== 'published') reject(404, 'not_found');
    return tree;
  };
  return reader ? read(reader) : readSnapshot(read);
}
export async function courseForLesson(reader: Reader, lessonId: string) {
  const [row] = await reader
    .select({ courseId: sections.courseId })
    .from(lessons)
    .innerJoin(sections, eq(sections.id, lessons.sectionId))
    .where(eq(lessons.id, lessonId));
  return requireValue(row).courseId;
}
function canonicalize(blocks: Block[]) {
  return blocks.map((b) => {
    if (b.type === 'video')
      return { ...b, src: resolveVideo(b.src)?.src ?? reject(400, 'invalid_input') };
    if (b.type === 'link') return { ...b, url: new URL(b.url).href };
    return b;
  });
}
async function validateTree(
  tx: Transaction,
  courseId: string,
  input: CourseInput,
  previous?: Curriculum,
) {
  const lang = input.defaultLocale;
  if (!input.translations[lang]?.title || input.translations[lang]?.description === undefined)
    reject(400, 'missing_default_translation');
  const ids = new Set<string>(),
    images = new Set<string>(),
    assets = new Set<string>();
  if (input.coverId) images.add(input.coverId);
  for (const section of input.sections) {
    if (!section.titles[lang]) reject(400, 'missing_default_translation');
    if (ids.has(section.id)) reject(400, 'duplicate_node');
    ids.add(section.id);
    for (const lesson of section.lessons) {
      if (ids.has(lesson.id)) reject(400, 'duplicate_node');
      ids.add(lesson.id);
      if (!lesson.translations[lang]?.title || !lesson.translations[lang]?.blocks)
        reject(400, 'missing_default_translation');
      for (const translation of Object.values(lesson.translations)) {
        if (!translation?.blocks) continue;
        translation.blocks = canonicalize(translation.blocks);
        for (const b of translation.blocks) {
          if (b.type === 'attachment') assets.add(b.assetId);
          if (b.type === 'image') images.add(b.assetId);
        }
      }
      const protectedIds = protectedVideos(lesson);
      await verifyReferences(tx, lesson.id, protectedIds);
      const expected = lesson.translations[lang]!.blocks!.filter((b) => b.type === 'video')
        .map((b) => b.id)
        .sort()
        .join(',');
      for (const t of Object.values(lesson.translations)) {
        if (
          t?.blocks &&
          t.blocks
            .filter((b) => b.type === 'video')
            .map((b) => b.id)
            .sort()
            .join(',') !== expected
        )
          reject(400, 'video_ids_differ');
      }
    }
  }
  const referenced = [...new Set([...images, ...assets])];
  if (referenced.length) {
    const rows = await tx
      .select({ id: files.assetId, mime: mediaAssets.mimeType })
      .from(files)
      .innerJoin(mediaAssets, eq(files.assetId, mediaAssets.id))
      .where(and(eq(files.courseId, courseId), inArray(files.assetId, referenced)));
    if (
      rows.length !== referenced.length ||
      rows.some((r) => images.has(r.id) && !r.mime.startsWith('image/'))
    )
      reject(400, 'invalid_asset');
  }
  // An editor may mint UUIDs offline. Existing IDs may only be reused within this tree.
  for (const s of previous?.sections ?? []) {
    ids.delete(s.id);
    for (const l of s.lessons) ids.delete(l.id);
  }
  if (ids.size) {
    const newIds = [...ids];
    if (
      (
        await tx
          .select({ id: sections.id })
          .from(sections)
          .where(inArray(sections.id, newIds))
          .limit(1)
      ).length ||
      (
        await tx
          .select({ id: lessons.id })
          .from(lessons)
          .where(inArray(lessons.id, newIds))
          .limit(1)
      ).length
    )
      reject(409, 'node_conflict');
  }
}
function protectedVideos(lesson: CourseInput['sections'][number]['lessons'][number]) {
  return Object.values(lesson.translations).flatMap((copy) =>
    (copy?.blocks ?? []).flatMap((b) =>
      b.type === 'video' && b.src.startsWith('/api/video/')
        ? [b.src.slice('/api/video/'.length)]
        : [],
    ),
  );
}
export async function persistTree(
  tx: Transaction,
  courseId: string,
  input: CourseInput,
  previous?: Curriculum,
) {
  await validateTree(tx, courseId, input, previous);
  if (previous) {
    const currentLessons = input.sections.flatMap((s) => s.lessons);
    const kept = new Set(currentLessons.flatMap(protectedVideos));
    const lessonIds = new Set(currentLessons.map((l) => l.id));
    const old = previous.sections.flatMap((s) => s.lessons);
    await releaseVideos(
      tx,
      old.flatMap(protectedVideos).filter((id) => !kept.has(id)),
      old.filter((l) => !lessonIds.has(l.id)).map((l) => l.id),
    );
  }
  const lang = input.defaultLocale;
  const details = {
    revision: (previous?.revision ?? 0) + 1,
    defaultLocale: lang,
    translations: input.translations,
  };
  await tx
    .insert(courseDetails)
    .values({ courseId, ...details })
    .onConflictDoUpdate({ target: courseDetails.courseId, set: details });
  const staleSections = new Set(previous?.sections.map((s) => s.id));
  const staleLessons = new Set(previous?.sections.flatMap((s) => s.lessons.map((l) => l.id)));
  // Free the positive unique positions before swapping or reparenting siblings.
  if (previous?.sections.length) {
    const oldSectionIds = previous.sections.map((s) => s.id);
    const [s] = await tx
      .select({ n: max(sections.position) })
      .from(sections)
      .where(eq(sections.courseId, courseId));
    const [l] = await tx
      .select({ n: max(lessons.position) })
      .from(lessons)
      .where(inArray(lessons.sectionId, oldSectionIds));
    await tx
      .update(sections)
      .set({
        position: sql`${sections.position} + ${Math.max(s.n ?? 0, input.sections.length) + 1}`,
      })
      .where(eq(sections.courseId, courseId));
    await tx
      .update(lessons)
      .set({ position: sql`${lessons.position} + ${Math.max(l.n ?? 0, 500) + 1}` })
      .where(inArray(lessons.sectionId, oldSectionIds));
  }
  for (const [position, s] of input.sections.entries()) {
    const base = { courseId, position, title: s.titles[lang]! };
    if (staleSections.delete(s.id))
      await tx.update(sections).set(base).where(eq(sections.id, s.id));
    else await tx.insert(sections).values({ id: s.id, ...base });
    const metadata = { status: s.status, titles: s.titles };
    await tx
      .insert(sectionDetails)
      .values({ sectionId: s.id, ...metadata })
      .onConflictDoUpdate({ target: sectionDetails.sectionId, set: metadata });
    for (const [position, l] of s.lessons.entries()) {
      const base = { sectionId: s.id, position, title: l.translations[lang]!.title! };
      if (staleLessons.delete(l.id)) await tx.update(lessons).set(base).where(eq(lessons.id, l.id));
      else await tx.insert(lessons).values({ id: l.id, ...base });
      const metadata = { status: l.status, preview: l.preview, translations: l.translations };
      await tx
        .insert(lessonDetails)
        .values({ lessonId: l.id, ...metadata })
        .onConflictDoUpdate({ target: lessonDetails.lessonId, set: metadata });
    }
  }
  if (staleLessons.size) await tx.delete(lessons).where(inArray(lessons.id, [...staleLessons]));
  if (staleSections.size) await tx.delete(sections).where(inArray(sections.id, [...staleSections]));
  return {
    id: courseId,
    revision: details.revision,
    unpublishedLessons: input.sections.flatMap((s) =>
      s.lessons
        .filter((l) => s.status !== 'published' || l.status !== 'published')
        .map((l) => l.id),
    ),
  };
}
export function saveCourse(
  input: CourseInput,
  publication: { lock(tx: Transaction): Promise<void>; grant(tx: Transaction, id: string): Promise<void> },
  update?: { id: string; revision: number },
) {
  return db().transaction(async (tx) => {
    const title =
      input.translations[input.defaultLocale]?.title ?? reject(400, 'missing_default_translation');
    const values = { title, slug: input.slug, status: input.status, coverId: input.coverId };
    if (input.status === 'published') await publication.lock(tx);
    if (update) {
      await lockCourse(tx, update.id);
      const prev = await readCurriculum(tx, update.id);
      if (update.revision !== prev.revision) reject(409, 'stale_revision');
      const result = await persistTree(tx, update.id, input, prev);
      await tx.update(courses).set(values).where(eq(courses.id, update.id));
      if (input.status === 'published' && prev.status !== 'published')
        await publication.grant(tx, update.id);
      await scheduleCourse(tx, update.id);
      return result;
    }
    if (input.coverId) reject(400, 'invalid_asset');
    const [row] = await tx.insert(courses).values(values).returning();
    const result = await persistTree(tx, row.id, input);
    if (input.status === 'published') await publication.grant(tx, row.id);
    return result;
  });
}
export function removeCourse(id: string, revision: number) {
  return db().transaction(async (tx) => {
    await lockCourse(tx, id);
    if ((await readCurriculum(tx, id)).revision !== revision) reject(409, 'stale_revision');
    if (
      (await tx.select({ id: orders.id }).from(orders).where(eq(orders.courseId, id)).limit(1))
        .length
    )
      reject(409, 'order_history');
    if (
      (
        await tx
          .select({ id: certificates.id })
          .from(certificates)
          .where(eq(certificates.courseId, id))
          .limit(1)
      ).length
    )
      reject(409, 'certificate_history');
    const assets = await tx.select({ id: files.assetId }).from(files).where(eq(files.courseId, id));
    for (const asset of assets)
      for (const key of ['attachments/' + asset.id, ...variantKeys(asset.id)]) await discardObject(tx, key);
    const tree = await readCurriculum(tx, id);
    await releaseVideos(
      tx,
      [],
      tree.sections.flatMap((s) => s.lessons.map((l) => l.id)),
    );
    await tx.delete(courses).where(eq(courses.id, id));
    if (assets.length)
      await tx.delete(mediaAssets).where(
        inArray(
          mediaAssets.id,
          assets.map((a) => a.id),
        ),
      );
  });
}
export async function reorderCourses(ids: string[]) {
  await db().transaction(async (tx) => {
    const rows = await tx
      .select({ id: courses.id, title: courses.title })
      .from(courses)
      .orderBy(courses.id)
      .for('update');
    if (
      new Set(ids).size !== rows.length ||
      ids.length !== rows.length ||
      rows.some((r) => !ids.includes(r.id))
    )
      reject(409, 'catalogue_changed');
    for (const [position, id] of ids.entries()) {
      const row = rows.find((r) => r.id === id)!;
      await tx
        .insert(courseDetails)
        .values({
          courseId: id,
          revision: 1,
          defaultLocale: 'en',
          translations: { en: { title: row.title, description: '' } },
          position,
        })
        .onConflictDoUpdate({ target: courseDetails.courseId, set: { position } });
    }
  });
}

export async function updateCourseCopy(
  tx: Transaction,
  courseId: string,
  revision: number,
  lang: Locale,
  title: string,
  description: string,
) {
  const previous = await readCurriculum(tx, courseId);
  if (previous.revision !== revision) reject(409, 'stale_revision');
  const translations = { ...previous.translations, [lang]: { title, description } };
  const details = { revision: revision + 1, defaultLocale: previous.defaultLocale, translations };
  await tx
    .insert(courseDetails)
    .values({ courseId, ...details })
    .onConflictDoUpdate({ target: courseDetails.courseId, set: details });
  if (lang === previous.defaultLocale)
    await tx.update(courses).set({ title }).where(eq(courses.id, courseId));
  return { id: courseId, revision: details.revision };
}
