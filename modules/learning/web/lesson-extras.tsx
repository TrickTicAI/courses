import { getTranslations } from 'next-intl/server';
import * as React from 'react';
import { LinkButton, LocalDate, StatusPage, art } from '@platform/ui';
import { db } from '../../../platform/db';
import {
  courseForLesson,
  readPublished,
  lessonText,
  localized,
  publicSections,
  type Locale,
} from '../../courses';
import { releaseStatuses, quizChoices } from '../../release-rules';
import { task, submissionsFor } from '../../assignments';
import { discussionEnabled, thread } from '../../discussions';
import { LearnerAssignment } from './assignment';
import { Discussion } from './discussion';
export async function LessonExtras({
  lessonId,
  courseId,
  userId,
}: {
  lessonId: string;
  courseId: string;
  userId: string;
}) {
  const [assignment, discuss] = await Promise.all([
    task(db(), lessonId),
    discussionEnabled(db(), courseId),
  ]);
  return (
    <>
      {assignment ? (
        <LearnerAssignment
          {...assignment}
          entries={await submissionsFor(db(), [lessonId], userId)}
        />
      ) : null}
      {discuss ? (
        <Discussion
          lessonId={lessonId}
          rows={await db().transaction((tx) => thread(tx, userId, lessonId))}
        />
      ) : null}
    </>
  );
}
export async function LockedLesson({
  lessonId,
  userId,
  locale,
}: {
  lessonId: string;
  userId?: string;
  locale: Locale;
}) {
  const t = await getTranslations({ locale, namespace: 'learning' });
  const tree = await readPublished(await courseForLesson(db(), lessonId));
  const state = (await releaseStatuses(db(), tree, userId)).get(lessonId);
  const lessons = publicSections(tree).flatMap((s) => s.lessons);
  const quizzes = await quizChoices(db(), tree.id);
  const reasons = [
    // In the learner's own time zone, to the minute.
    ...(state?.opensAt && state.opensAt > new Date()
      ? [<LocalDate key="opens" value={state.opensAt} locale={locale} template={t('opens', { date: '{date}' })} />]
      : []),
    ...(state?.needsAccess ? [t('enrolFirst')] : []),
    ...(state?.lessons ?? []).map((id) => {
      const l = lessons.find((l) => l.id === id);
      return t('needsLesson', {
        title: l ? lessonText(l.translations, locale, tree.defaultLocale).title : t('notAvailable'),
      });
    }),
    ...(state?.quizzes ?? []).map((id) => {
      const q = quizzes.find((q) => q.id === id);
      return t('needsQuiz', {
        title: q ? localized(q.content.titles, locale, tree.defaultLocale)! : t('notAvailable'),
      });
    }),
  ];
  return (
    <StatusPage
      art={art.lock}
      title={t('locked')}
      description={reasons.map((reason, i) => (
        <React.Fragment key={i}>
          {i ? ' · ' : null}
          {reason}
        </React.Fragment>
      ))}
      action={
        <LinkButton variant="primary" href={`/${locale}/courses/${tree.slug}`}>
          {t('back')}
        </LinkButton>
      }
    />
  );
}
