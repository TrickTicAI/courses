import { z } from 'zod';
import { db } from '../../../platform/db';
import { ApiProblem } from '../../../platform/http/router';
import { setSetting } from '../../../platform/settings';
import { type Agent, type Permission } from '../../access-tokens';
import { createInvite, listInvites, revokeInvite } from '../../accounts';
import { analytics } from '../../analytics';
import { accessInput, coursePrice, manualAccess, refundOrder, savePrice } from '../../billing';
import {
  block,
  courseInput,
  listCourses,
  locale,
  readCurriculum,
  removeCourse,
  saveCourse,
  title,
  saveQuiz,
  quizInput,
  adminQuizzes,
  mediaInput,
  storeMedia,
  type Curriculum,
} from '../../courses';
import { couponInput, createCoupon } from '../../coupons';
import {
  currencySchema,
  dateFilters,
  detail,
  listOrders,
  majorAmount,
  validatePeriod,
} from '../../orders';

import { results } from './results';

function operation<S extends z.ZodType>(
  name: keyof typeof results,
  permission: Permission,
  description: string,
  input: S,
  run: (args: z.output<S>, agent: Agent) => Promise<unknown>,
  destructive = false,
) {
  return {
    name,
    permission,
    description,
    schema: z.toJSONSchema(input, { io: 'input' }),
    outputSchema: z.toJSONSchema(results[name]),
    destructive,
    run: (args: unknown, agent: Agent) => {
      const parsed = input.safeParse(args);
      if (!parsed.success) throw new ApiProblem(400, 'invalid_input');
      return run(parsed.data, agent).then((value) => results[name].parse(value));
    },
  };
}
const id = z.uuid();
const revision = z.int().positive();
const versioned = z.object({ courseId: id, revision });
const language = locale.default('en');
const pagination = z.object({
  limit: z.int().min(1).max(100).default(30),
  offset: z.int().nonnegative().default(0),
});
const confirm = z
  .literal(true)
  .describe('Set true only after the operator explicitly approves this action.');
// The same pictures, size limit and content check as the cover upload in the course editor.
const coverImage = mediaInput
  .pick({ name: true, data: true })
  .extend({ mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']) })
  .describe('The picture: a file name, its type and the file bytes in base64 (4 MiB at most).');
async function edit(
  input: z.infer<typeof versioned>,
  change: (tree: Curriculum) => void,
  draftOnly = true,
) {
  const tree = await readCurriculum(db(), input.courseId);
  if (tree.revision !== input.revision) throw new ApiProblem(409, 'stale_revision');
  if (draftOnly && tree.status !== 'draft') throw new ApiProblem(409, 'draft_required');
  change(tree);
  return saveCourse(courseInput.parse(tree), { id: tree.id, revision: input.revision });
}
export const operations = [
  operation(
    'list_courses',
    'read',
    'List courses, including drafts, in the chosen language.',
    z.object({ locale: language }),
    (a) => listCourses(a.locale, true),
  ),
  operation(
    'read_course',
    'read',
    'Read the curriculum, revision, price and editable quizzes.',
    z.object({ courseId: id }),
    async (a) => {
      const tree = await readCurriculum(db(), a.courseId);
      const { amountMinor, currency } = await coursePrice(a.courseId, true);
      return { ...tree, price: { amountMinor, currency }, quizzes: await adminQuizzes(a.courseId) };
    },
  ),
  operation(
    'create_course',
    'content',
    'Create a draft course. The slug is its unique URL segment.',
    z.object({
      slug: courseInput.shape.slug,
      title,
      description: z.string().max(8000).default(''),
      locale: language,
    }),
    (a) =>
      saveCourse({
        slug: a.slug,
        translations: { [a.locale]: { title: a.title, description: a.description } },
        status: 'draft',
        coverId: null,
        sections: [],
        defaultLocale: a.locale,
      }),
  ),
  operation(
    'edit_course',
    'content',
    'Update the title and description of a draft at the supplied revision.',
    versioned.extend({ title, description: z.string().max(8000) }),
    (a) =>
      edit(a, (tree) => {
        tree.translations[tree.defaultLocale] = { title: a.title, description: a.description };
      }),
  ),
  operation(
    'save_section',
    'content',
    'Create a draft section, or edit the named section by supplying sectionId.',
    versioned.extend({ sectionId: id.optional(), title }),
    async (a) => {
      const sectionId = a.sectionId ?? crypto.randomUUID();
      const saved = await edit(a, (tree) => {
        const titles = { [tree.defaultLocale]: a.title };
        if (!a.sectionId)
          tree.sections.push({ id: sectionId, titles, status: 'draft', lessons: [] });
        else {
          const section = tree.sections.find((s) => s.id === sectionId);
          if (!section) throw new ApiProblem(404, 'not_found');
          Object.assign(section.titles, titles);
          section.status = 'draft';
        }
      });
      return { ...saved, sectionId };
    },
  ),
  operation(
    'save_lesson',
    'content',
    'Create or edit a draft lesson in the selected section.',
    versioned.extend({
      sectionId: id,
      lessonId: id.optional(),
      title,
      blocks: z.array(block).max(200),
    }),
    async (a) => {
      const lessonId = a.lessonId ?? crypto.randomUUID();
      const saved = await edit(a, (tree) => {
        const section = tree.sections.find((s) => s.id === a.sectionId);
        if (!section) throw new ApiProblem(404, 'not_found');
        const translations = { [tree.defaultLocale]: { title: a.title, blocks: a.blocks } };
        if (!a.lessonId)
          section.lessons.push({ id: lessonId, status: 'draft', preview: false, translations });
        else {
          const lesson = section.lessons.find((l) => l.id === lessonId);
          if (!lesson) throw new ApiProblem(404, 'not_found');
          Object.assign(lesson.translations, translations);
          lesson.status = 'draft';
        }
      });
      return { ...saved, lessonId };
    },
  ),
  operation(
    'save_quiz',
    'content',
    'Create or revise a quiz on a draft course. Include update to edit the existing quiz.',
    z.object({ quiz: quizInput, update: z.object({ id, version: revision }).optional() }),
    (a) => saveQuiz(a.quiz, a.update, true),
  ),
  operation(
    'publish_course',
    'content',
    'Publish a reviewed draft. Include publishLessons to publish all sections and lessons.',
    versioned.extend({ publishLessons: z.boolean().default(false) }),
    (a) =>
      edit(a, (tree) => {
        tree.status = 'published';
        if (a.publishLessons)
          for (const section of tree.sections) {
            section.status = 'published';
            for (const lesson of section.lessons) lesson.status = 'published';
          }
      }),
  ),
  operation(
    'set_course_cover',
    'content',
    'Upload a picture and make it the course cover, or pass image null to remove the cover. Works on draft and published courses at the supplied revision.',
    versioned.extend({ image: coverImage.nullable() }),
    async (a, agent) => {
      const tree = await readCurriculum(db(), a.courseId);
      if (tree.revision !== a.revision) throw new ApiProblem(409, 'stale_revision');
      const coverId = a.image
        ? (await storeMedia(agent.ownerId, { courseId: a.courseId, ...a.image })).id
        : null;
      const saved = await edit(a, (t) => void (t.coverId = coverId), false);
      return { ...saved, coverId };
    },
  ),
  operation(
    'delete_course',
    'content',
    'Permanently delete an eligible course after confirmation.',
    versioned.extend({ confirm }),
    async (a) => {
      await removeCourse(a.courseId, a.revision);
      return { ok: true };
    },
    true,
  ),
  operation(
    'grant_enrolment',
    'people',
    'Grant course access to an existing learner by email.',
    accessInput,
    (a, agent) => manualAccess(a, true, agent.ownerId),
  ),
  operation(
    'remove_enrolment',
    'people',
    'Revoke the manual enrolment after confirmation.',
    accessInput.extend({ confirm }),
    (a, agent) => manualAccess(a, false, agent.ownerId),
    true,
  ),
  operation(
    'list_invitations',
    'people',
    'List invitations and expiry dates.',
    pagination,
    (a, agent) => listInvites({ actorId: agent.ownerId }, a.limit, a.offset),
  ),
  operation(
    'invite_learner',
    'people',
    'Email a learner invitation for an optional course.',
    z.object({
      email: z.email(),
      courseId: id.optional(),
      locale: language,
      days: z.int().min(1).max(30).default(7),
    }),
    async (a, agent) => {
      const { id, delivery } = await createInvite(
        { actorId: agent.ownerId },
        { ...a, role: 'learner', sendEmail: true },
      );
      return { id, delivery };
    },
  ),
  operation(
    'revoke_invitation',
    'people',
    'Revoke an unused invitation after confirmation.',
    z.object({ id, confirm }),
    (a, agent) => revokeInvite({ actorId: agent.ownerId }, a.id),
    true,
  ),
  operation(
    'create_coupon',
    'selling',
    'Create a percentage or fixed amount discount.',
    z.object({ coupon: couponInput }),
    async (a) => {
      await createCoupon(a.coupon);
      return { code: a.coupon.code };
    },
  ),
  operation(
    'set_course_price',
    'selling',
    'Set the price of a course in major units, such as "49.90". An amount of "0" makes the course free. Without a currency, the course keeps its current one, or the school currency if it has no price yet.',
    z.object({ courseId: id, amount: majorAmount, currency: currencySchema.optional() }),
    async (a) =>
      savePrice(a.courseId, a.amount, a.currency ?? (await coursePrice(a.courseId, true)).currency),
  ),
  operation('list_orders', 'read', 'Read a page of orders, newest first.', pagination, (a) =>
    listOrders({}, a.limit, a.offset),
  ),
  operation('read_order', 'read', 'Read an order and its payment history.', z.object({ id }), (a) =>
    detail(a.id),
  ),
  operation(
    'refund_order',
    'selling',
    'Request a full refund after explicit confirmation.',
    z.object({ id, confirm }),
    (a, agent) => refundOrder(a.id, agent.ownerId),
    true,
  ),
  operation(
    'read_analytics',
    'read',
    'Read revenue and learning metrics. Defaults to the past 30 days.',
    dateFilters,
    (a) => {
      const to = a.to ? new Date(a.to) : new Date();
      const from = a.from ? new Date(a.from) : new Date(to.getTime() - 30 * 86400000);
      validatePeriod(from.toISOString(), to.toISOString());
      return analytics({ from, to, courseId: a.courseId });
    },
  ),
  operation(
    'rename_school',
    'settings',
    'Change the school display name. Requires an owner token.',
    z.object({ name: z.string().trim().min(1).max(150) }),
    async (a) => {
      await setSetting('site.name', a.name);
      return { ok: true };
    },
  ),
];
export type Operation = (typeof operations)[number];
export const byName = new Map<string, Operation>(operations.map((op) => [op.name, op]));
