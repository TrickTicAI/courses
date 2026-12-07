import LessonPage from '@/modules/courses/web/pages/lesson';
import { LessonExtras, LockedLesson } from '@/modules/learning/web/lesson-extras';

export { generateMetadata } from '@/modules/courses/web/pages/lesson';

export default function Page({ params }: { params: Promise<{ locale: string; lessonId: string }> }) {
  return <LessonPage params={params} locked={(props) => <LockedLesson {...props} />} extras={(props) => <LessonExtras {...props} />} />;
}
