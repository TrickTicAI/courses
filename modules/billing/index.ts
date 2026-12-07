export { lockSellingCatalog } from './server/fulfilment';
export { grantNewCatalogCourse } from './server/plans';
export { orderCourseIds } from './server/offers';
import { type InterfaceLocale } from '../../platform/i18n/locales';
export { eraseQueuedBillingMail } from './server/mail';
export { billingPayments, billingEvents } from './db/schema';
export { coursePrice, savePrice } from './server/prices';
export { courseAccess, type Period, type LearningMetrics } from './server/peers';
/**
 * The course page's purchase control, a server component: `<CoursePurchaseSlot courseId locale />`.
 * Loaded on first render so server-only importers of this index (API routes, tests) skip the UI.
 */
export async function CoursePurchaseSlot(props: { courseId: string; locale: InterfaceLocale }) {
  const { CoursePurchaseSlot: Slot } = await import('./web/purchase-slot');
  return Slot(props);
}

export { billingPlans, billingOrderCourses, billingDocuments } from './db/schema';
export { accessInput } from './server/access-input';
export async function manualAccess(
  ...args: Parameters<typeof import('./server/admin-service').manualAccess>
) {
  return (await import('./server/admin-service')).manualAccess(...args);
}
export async function refundOrder(id: string, actorId: string) {
  return (await import('./server/admin-service')).refundOrder(id, actorId);
}
