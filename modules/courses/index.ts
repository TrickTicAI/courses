export { grantCourseAccess, revokeCourseAccess } from './server/access';
export { hasCourseAccess, activeEnrolments } from './server/access-filter';
export { learnerRecords } from './server/personal-records';
export { getCourseProgress, getCourseProgressRows } from './server/learning';
export { getLearningMetrics } from './server/metrics';
export { moveLegacyFiles, storeMedia, mediaInput } from './server/media';
export { authorizeLessonVideo } from './server/learning';
export { courseArchive, exportCourse, importCourse } from './server/archive';
export { listPublicCourses } from './server/public-catalogue';
export { resolveVideo } from './server/content';
export { teachingSessions } from './server/events';
export type { CourseInput, Curriculum, Locale, Block } from './server/content';
export { lockCourse } from './server/common';
export { activeGrant } from './server/access-filter';
export {
  updateCourseCopy,
  readCurriculum,
  readPublished,
  publicSections,
  courseForLesson,
} from './server/curriculum';
export { passedQuizIds, visibleLesson, finishIfEligible } from './server/learning';
export { notify } from './server/notices';
export { quizzes, progress, grants } from './db/schema';
export { lessonText, localized, httpsUrl } from './server/content';
export { requireLearning } from './server/learning';
export { refreshPublicPages } from './server/cache';
export { courseInput, curriculum, sectionInput, lessonInput, block, locale, title } from './server/content';
export { listCourses, removeCourse } from './server/curriculum';
export { quizInput } from './server/quiz-schema';
export {catalogItem, saved, versioned} from './server/views';
export { saveQuiz, adminQuizzes } from './server/quizzes';

export async function saveCourse(
  input: Parameters<typeof import('./server/curriculum').saveCourse>[0],
  update?: { id: string; revision: number },
) {
  const { lockSellingCatalog, grantNewCatalogCourse } = await import('../billing');
  const { saveCourse } = await import('./server/curriculum');
  return saveCourse(input, { lock: tx => lockSellingCatalog(tx, true), grant: grantNewCatalogCourse }, update);
}
export { catalogueItems, type PriceSlot, type CourseCardItem } from './web/lib/catalogue-items';
export { CourseGrid } from './web/parts/course-grid';
export { EventTime, DateTile } from './web/parts/time';
