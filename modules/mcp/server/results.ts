import { z } from 'zod';
import { catalogItem, curriculum, quizInput, saved, versioned } from '../../courses';
import { orderDetail, orderView } from '../../orders';
import { invite } from '../../accounts';
import { analyticsView } from '../../analytics';
const ok = z.object({ ok: z.boolean() }),
  access = z.object({
    changed: z.boolean(),
    notification: z.enum(['queued', 'not_configured', 'unchanged']),
  });
// Parse every successful result before it leaves the application. Extra service fields
// must be explicitly added here before they can become part of the public contract.
export const results = {
  list_courses: z.array(catalogItem),
  read_course: curriculum.extend({
    price: z.object({ amountMinor: z.int(), currency: z.string() }),
    quizzes: z.array(quizInput.extend(versioned.shape)),
  }),
  create_course: saved,
  edit_course: saved,
  save_section: saved.extend({ sectionId: z.uuid() }),
  save_lesson: saved.extend({ lessonId: z.uuid() }),
  save_quiz: versioned,
  publish_course: saved,
  set_course_cover: saved.extend({ coverId: z.uuid().nullable() }),
  delete_course: ok,
  grant_enrolment: access,
  remove_enrolment: access,
  list_invitations: z.object({ items: z.array(invite) }),
  invite_learner: z.object({
    id: z.uuid(),
    delivery: z.enum(['queued', 'not_configured', 'link_only']),
  }),
  revoke_invitation: ok,
  create_coupon: z.object({ code: z.string() }),
  set_course_price: z.object({
    courseId: z.uuid(),
    amountMinor: z.int(),
    currency: z.string(),
  }),
  list_orders: z.object({ items: z.array(orderView), hasMore: z.boolean() }),
  read_order: orderDetail,
  refund_order: z.object({ status: z.enum(['refunded', 'refund_pending', 'disputed']) }),
  read_analytics: analyticsView,
  rename_school: ok,
};
