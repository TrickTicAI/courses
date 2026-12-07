import CustomPage from '@/modules/pages/web/public';
import { coursePrice } from '@/modules/billing';
export { generateMetadata } from '@/modules/pages/web/public';

// A courses section's cards show each course's price from the selling module.
export default function Page(props: { params: Promise<{ slug: string; locale: string }> }) {
  return <CustomPage {...props} price={(courseId) => coursePrice(courseId).catch(() => null)} />;
}
