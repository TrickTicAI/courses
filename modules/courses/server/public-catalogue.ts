import { listCourses } from './curriculum';
import type { Locale } from './content';
export const listPublicCourses = (locale: Locale) => listCourses(locale, false);
