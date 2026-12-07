import DefaultHome, { generateMetadata as defaultMetadata } from '@/modules/courses/web/pages/home';
import { CustomPublicPage, customMetadata } from '@/modules/pages/web/public';
import { publishedPage } from '@/modules/pages';
import { localeOf } from '@/platform/i18n';
import { coursePrice } from '@/modules/billing';
type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata(props: Props) {
  return await customMetadata('home', localeOf((await props.params).locale)) ?? defaultMetadata(props);
}
// Course cards show each course's price from the selling module (nothing personal is read).
const price = (courseId: string) => coursePrice(courseId).catch(() => null);
export default async function Home(props: Props) {
  const locale = localeOf((await props.params).locale);
  return await publishedPage('home', locale) ? <CustomPublicPage slug="home" locale={locale} price={price} /> : <DefaultHome {...props} price={price} />;
}
export const revalidate = 30;
export const generateStaticParams = () => [];
