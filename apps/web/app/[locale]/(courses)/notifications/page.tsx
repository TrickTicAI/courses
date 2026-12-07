import { NotificationsPage } from '@/modules/courses/web/pages/learner';
import { NoticeSettings } from '@/modules/learning/web/notice-settings';

export { notificationsMetadata as generateMetadata } from '@/modules/courses/web/pages/learner';

export default function Page({ params }: { params: Promise<{ locale: string }> }) {
  return <NotificationsPage params={params} preferences={(props) => <NoticeSettings {...props} />} />;
}
