export { default, generateMetadata } from '@/modules/courses/web/pages/verify';

// The same for every visitor: rendered on first request, then served from cache for 30 s.
export const revalidate = 30;
export const generateStaticParams = () => [];
