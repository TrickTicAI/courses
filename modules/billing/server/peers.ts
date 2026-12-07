import { type InterfaceLocale } from '../../../platform/i18n/locales';
import { getSetting } from '../../../platform/settings';
import { registry } from '../../../platform/settings/registry.gen';
import type { Transaction } from '../../../platform/db';
import { CommerceError } from '../../orders';

type Locale = InterfaceLocale;
type Grant = {
  userId: string;
  courseId: string;
  source: string;
  expiresAt?: Date | null;
  locale?: Locale;
};
export type Period = { from: Date; to: Date; courseId?: string };
export type LearningMetrics = {
  enrolments: number;
  activeLearners: number;
  completions: number;
  courses: {
    courseId: string;
    title: string;
    enrolments: number;
    activeLearners: number;
    completions: number;
    cohortCompleted: number;
  }[];
  lessons: {
    courseId: string;
    lessonId: string;
    title: string;
    sectionPosition: number;
    lessonPosition: number;
    reached: number;
    completed: number;
    cohortCompleted: number;
  }[];
};
type Courses = {
  grantCourseAccess(tx: Transaction, input: Grant): Promise<void>;
  revokeCourseAccess(
    tx: Transaction,
    input: Pick<Grant, 'userId' | 'courseId' | 'source'>,
  ): Promise<void>;
  hasCourseAccess(userId: string, courseId: string, database?: Transaction): Promise<boolean>;
  getLearningMetrics(period: Period): Promise<LearningMetrics>;
};
type Accounts = {
  getAccountLocale(userId: string, tx?: Transaction): Promise<Locale>;
  issueBuyerClaim(
    tx: Transaction,
    orderId: string,
    locale: Locale,
  ): Promise<{ code: string; url: string }>;
};
// Literal imports keep unrelated modules and their client components out of the course screens.
async function publicModule<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (error) {
    if (
      error instanceof Error &&
      /Cannot find module|Module not found|Unknown variable dynamic import/.test(error.message)
    )
      throw new CommerceError(503, 'feature_unavailable');
    throw error;
  }
}
export const courseAccess = () => publicModule<Courses>(() => import('../../courses'));
export const buyerAccounts = () => publicModule<Accounts>(() => import('../../accounts'));

function installedSetting(key: string): key is keyof typeof registry {
  return Object.hasOwn(registry, key);
}
export async function guestPolicy(): Promise<'allowed' | 'invitation'> {
  const key: string = 'settings.signupMode';
  if (installedSetting(key) && (await getSetting(key)) === 'invitation') return 'invitation';
  return 'allowed';
}
