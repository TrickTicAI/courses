import CataloguePage from '@/modules/courses/web/pages/catalogue';
import { coursePrice } from '@/modules/billing';
export { generateMetadata } from '@/modules/courses/web/pages/catalogue';

// The same for every visitor: rendered on first request, then served from cache for 30 s.
export const revalidate = 30;
export const generateStaticParams = () => [];

// Each card shows the course's price from the selling module (nothing personal is read).
export default function Page(props: { params: Promise<{ locale: string }> }) {
  return <CataloguePage {...props} price={(courseId) => coursePrice(courseId).catch(() => null)} />;
}
