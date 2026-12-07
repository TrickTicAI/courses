import { defineModule } from '../../platform/http/module.ts';

/**
 * `area` and `icon` place each entry in the shared public header, learner places
 * or admin side navigation (platform/frame).
 */
export default defineModule({
  id: 'courses',
  navigation: [
    { path: '/dashboard', label: 'nav.home', area: 'learner', icon: 'house' },
    { path: '/my-courses', label: 'nav.myCourses', area: 'learner', icon: 'book-open' },
    { path: '/courses', label: 'nav.catalogue', area: 'public', icon: 'compass', order: 10 },
    { path: '/events', label: 'nav.events', short: 'nav.eventsShort', area: 'public', icon: 'calendar', order: 20 },
    { path: '/certificates', label: 'nav.certificates', area: 'learner', icon: 'award' },
    { path: '/notifications', label: 'nav.notifications', area: 'learner', icon: 'bell', count: '/api/courses/notifications/unread', latest: '/api/courses/notifications/latest' },
    { path: '/admin/courses', label: 'nav.adminCourses', area: 'admin', icon: 'book-open', order: 10 },
    { path: '/admin/events', label: 'nav.adminEvents', short: 'nav.eventsShort', area: 'admin', icon: 'calendar', order: 11 },
    { path: '/admin/announcements', label: 'nav.adminAnnouncements', area: 'admin', icon: 'megaphone', order: 12 },
  ],
});
