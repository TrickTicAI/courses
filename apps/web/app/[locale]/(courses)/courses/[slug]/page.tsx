import { CoursePage } from '@/modules/courses/web/pages/course';
import { PublicReviews } from '@/modules/learning/web/public-reviews';
import { ReviewForm } from '@/modules/learning/web/review-form';
import { CoursePurchaseSlot } from '@/modules/billing';
export { generateMetadata } from '@/modules/courses/web/pages/course';

// The same for every visitor (personal progress loads in the browser): cached for 30 s.
export const revalidate = 30;
export const generateStaticParams = () => [];

// The purchase box finds the viewer in the browser, so the page stays cacheable.
export default function Page(props: { params: Promise<{ locale: string; slug: string }> }) {
  return (
    <CoursePage
      {...props}
      reviews={(props) => <PublicReviews {...props} />}
      reviewEditor={(courseId) => <ReviewForm courseId={courseId} />}
      purchase={(c) => <CoursePurchaseSlot courseId={c.courseId} locale={c.locale} />}
    />
  );
}
