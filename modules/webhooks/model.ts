import { z } from 'zod';
export const eventName = z.enum([
  'order.paid',
  'order.refunded',
  'enrolment.granted',
  'enrolment.removed',
  'course.completed',
  'user.registered',
]);
export type EventName = z.infer<typeof eventName>;
export const subscriptionInput = z
  .object({ url: z.url().max(2048), events: z.array(eventName).min(1).max(6) })
  .strict();
