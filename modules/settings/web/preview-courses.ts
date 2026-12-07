import { listPublicCourses } from '../../courses';
import type { Locale } from './shared';
import type { PreviewCourse } from './preview';

/** The school's first published courses, as the settings and setup previews draw them. */
export async function previewCourses(locale: Locale, count = 2): Promise<PreviewCourse[]> {
  const list = await listPublicCourses(locale).catch(() => []);
  return list.slice(0, count).map((course) => ({
    title: course.title,
    description: course.description,
    cover: course.coverId ? `/api/courses/media/${course.coverId}` : null,
  }));
}
