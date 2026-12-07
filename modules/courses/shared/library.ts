import type { LibraryItem } from '../server/views';

export function libraryStatus(course: LibraryItem) {
  if (course.completed) return 'done';
  if (
    course.next.kind === 'assignment' ||
    course.next.kind === 'lessonQuiz' ||
    course.next.kind === 'finalQuiz'
  )
    return 'assessment';
  return course.lastStudiedAt ? 'inProgress' : 'notStarted';
}

export function libraryAction(course: LibraryItem, locale: string) {
  const here = `/${locale}/courses/${course.slug}`;
  const { next } = course;
  switch (next.kind) {
    case 'lesson':
      return {
        href: `/${locale}/learn/${next.id}`,
        label: course.lastStudiedAt ? 'resume' : 'start',
        detail: next.title,
      } as const;
    case 'assignment':
      return {
        href: `/${locale}/learn/${next.id}#assignment`,
        label: 'viewAssignment',
        detail: next.title,
      } as const;
    case 'lessonQuiz':
      return {
        href: `/${locale}/learn/${next.id}#lesson-quizzes`,
        label: 'takeQuiz',
        detail: next.title,
      } as const;
    case 'finalQuiz':
      return { href: `${here}/quiz`, label: 'takeFinalQuiz', detail: null } as const;
    case 'overview':
      return {
        href: here,
        label: course.completed ? 'review' : 'viewCourse',
        detail: null,
      } as const;
  }
}
