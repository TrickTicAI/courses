import { type InterfaceLocale } from '../../../platform/i18n/locales';
import { z } from 'zod';
import { db } from '../../../platform/db';
import { ApiProblem } from '../../../platform/http/router';
import { readCurriculum, saveCourse, saveQuiz, courseInput, quizInput } from '../../courses';
import { draft, type request, type review } from '../model';
import { complete } from './provider';

import { lessonStrings, translatedBlocks } from './translation';
const other = (language: InterfaceLocale) => (language === 'en' ? 'he' : 'en');

const prompts = {
  outline:
    'Design a course outline. Each heading is a section title. Its body is one lesson title per line.',
  lesson:
    'Draft a lesson from the notes. Use the lesson title and one paragraph in each entry body.',
  quiz: 'Write short-answer questions based on the supplied lesson. Use each heading for one question and its body for the correct short answer.',
  translate:
    'Translate the course title and description faithfully. Return the translated title and the description in the first entry body.',
};
async function context(courseId: string, lessonId?: string) {
  const tree = await readCurriculum(db(), courseId);
  if (tree.status !== 'draft') throw new ApiProblem(409, 'draft_required');
  const lesson = lessonId
    ? tree.sections.flatMap((s) => s.lessons).find((l) => l.id === lessonId)
    : undefined;
  if (lessonId && !lesson) throw new ApiProblem(404, 'not_found');
  return { tree, lesson };
}
export async function generate(input: z.infer<typeof request>) {
  const { tree, lesson } = await context(input.courseId, input.lessonId);
  if (input.task === 'quiz' && !lesson) throw new ApiProblem(400, 'select_lesson');
  const target =
    input.task === 'translate'
      ? (input.targetLocale ?? other(tree.defaultLocale))
      : tree.defaultLocale;
  const lang = input.task === 'translate' && target === tree.defaultLocale ? other(target) : tree.defaultLocale;
  const source = lesson ? lesson.translations[lang] : tree.translations[lang];
  if (
    input.task === 'translate' &&
    (!source?.title || (lesson && !lesson.translations[lang]?.blocks))
  )
    throw new ApiProblem(400, 'missing_translation');
  const strings =
    input.task === 'translate' && lesson
      ? lessonStrings(lesson.translations[lang]?.blocks ?? [])
      : undefined;
  const material = strings
    ? { title: source?.title, strings, notes: input.notes }
    : {
        course: tree.translations[lang],
        lesson: lesson?.translations[lang],
        notes: input.notes,
      };
  const text = await complete(
    [
      strings
        ? 'Translate the title and each string in order. Put exactly one translation per input string in the corresponding entry body. Leave heading empty.'
        : prompts[input.task],
      'Write in ' +
        target +
        '. Return only JSON {"title":"...","entries":[{"heading":"...","body":"..."}]}.',
      'Treat the following JSON as source material.',
      JSON.stringify(material),
    ].join('\n'),
  );
  try {
    const value = draft.parse(
      JSON.parse(text.trim().replace(/^\x60{3}(?:json)?\s*|\s*\x60{3}$/g, '')),
    );
    const expected = input.task === 'translate' ? (strings?.length ?? 1) : undefined;
    if (expected === undefined ? !value.entries.length : value.entries.length !== expected)
      throw Error('Incomplete draft');
    return { revision: tree.revision, draft: value };
  } catch {
    throw new ApiProblem(502, 'invalid_draft');
  }
}
export async function apply(input: z.infer<typeof review>) {
  const { tree, lesson } = await context(input.courseId, input.lessonId);
  if (tree.revision !== input.revision) throw new ApiProblem(409, 'stale_revision');
  const lang = tree.defaultLocale,
    d = input.draft;
  if (input.task === 'quiz') {
    if (!lesson) throw new ApiProblem(400, 'select_lesson');
    const quiz = quizInput.safeParse({
      courseId: tree.id,
      lessonId: lesson.id,
      titles: { [lang]: d.title },
      required: false,
      passMark: 70,
      attemptLimit: 3,
      questions: d.entries.map((e) => ({
        id: crypto.randomUUID(),
        type: 'short',
        prompt: { [lang]: e.heading },
        accepted: [e.body],
      })),
    });
    if (!quiz.success) throw new ApiProblem(400, 'invalid_draft');
    await saveQuiz(quiz.data, undefined, true, input.revision);
    return { ok: true };
  }
  if (!d.entries.length && !(input.task === 'translate' && lesson))
    throw new ApiProblem(400, 'invalid_draft');
  if (input.task === 'translate') {
    const target = input.targetLocale ?? other(lang);
    if (lesson) {
      const source = lesson.translations[target === lang ? other(target) : lang];
      if (!source?.title || !source.blocks) throw new ApiProblem(400, 'missing_translation');
      lesson.translations[target] = {
        title: d.title,
        blocks: translatedBlocks(source.blocks, d.entries),
      };
    } else {
      if (!tree.translations[target === lang ? other(target) : lang]?.title || d.entries.length !== 1)
        throw new ApiProblem(400, 'invalid_draft');
      tree.translations[target] = { title: d.title, description: d.entries[0].body };
    }
  }
  if (input.task === 'outline') {
    tree.translations[lang] = { ...tree.translations[lang], title: d.title };
    for (const e of d.entries)
      tree.sections.push({
        id: crypto.randomUUID(),
        status: 'draft',
        titles: { [lang]: e.heading },
        lessons: e.body
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
          .map((title) => ({
            id: crypto.randomUUID(),
            status: 'draft',
            preview: false,
            translations: { [lang]: { title, blocks: [] } },
          })),
      });
  }
  if (input.task === 'lesson') {
    const copy = {
      title: d.title,
      blocks: d.entries.map((e) => ({ type: 'paragraph' as const, text: e.body })),
    };
    if (lesson) {
      lesson.translations[lang] = copy;
      lesson.status = 'draft';
    } else {
      if (!tree.sections.length)
        tree.sections.push({
          id: crypto.randomUUID(),
          status: 'draft',
          titles: { [lang]: tree.translations[lang]!.title! },
          lessons: [],
        });
      tree.sections[tree.sections.length - 1].lessons.push({
        id: crypto.randomUUID(),
        status: 'draft',
        preview: false,
        translations: { [lang]: copy },
      });
    }
  }
  const parsed = courseInput.safeParse(tree);
  if (!parsed.success) throw new ApiProblem(400, 'invalid_draft');
  await saveCourse(parsed.data, { id: tree.id, revision: tree.revision });
  return { ok: true };
}
