import { listGroups } from '../../../groups';
import { listCourses } from '../../server/curriculum';
import { announcementReach, sentAnnouncements } from '../../server/owner-summary';
import { AdminFrame } from '../../../../platform/frame/admin';
import { pageLocale, requireAdmin, staticMetadata } from '../lib/server';
import { AnnouncementForm } from './announcements-client';

type Props = { params: Promise<{ locale: string }> };

export function generateMetadata({ params }: Props) {
  return staticMetadata(params, 'adminAnnouncements', '/admin/announcements', false);
}

export default async function AnnouncementsPage({ params }: Props) {
  const locale = await pageLocale(params);
  await requireAdmin(locale, '/admin/announcements');
  const [courses, groups, sent, reach] = await Promise.all([
    listCourses(locale, true),
    listGroups(),
    sentAnnouncements(locale),
    announcementReach(),
  ]);
  return (
    <AdminFrame locale={locale} path="/admin/announcements">
      <AnnouncementForm
        locale={locale}
        groups={groups}
        sent={sent}
        reach={reach}
        courses={courses.filter((c) => c.status === 'published').map((c) => ({ id: c.id, title: c.title }))}
      />
    </AdminFrame>
  );
}
