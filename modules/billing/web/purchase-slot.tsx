import { CommerceError } from '../../orders';
import { courseOffer } from '../server/catalog';
import type { Locale } from './format';
import { PurchaseBox } from './purchase-box';

/**
 * The course page's purchase control (price, coupon, buy or free enrolment). The courses module
 * renders it only for viewers without access. It reads nothing personal on the server, so the
 * course page stays the same for everyone and cacheable; the browser finds out who is signed in.
 */
export async function CoursePurchaseSlot({ courseId, locale }: { courseId: string; locale: Locale }) {
  const offer = await courseOffer(courseId).catch((error) => {
    if (error instanceof CommerceError && error.code === 'course_not_found') return null;
    throw error;
  });
  if (!offer) return null;
  return <PurchaseBox locale={locale} offer={offer} />;
}
