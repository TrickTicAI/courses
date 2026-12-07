/** In published syllabus order. Hidden lessons and their quiz gates never count. */
type Lesson = { id: string; completedAt: Date | null; lastAt: Date | null };

export function learnerProgress<T extends Lesson>(lessons: T[], outstanding: Set<string | null>) {
  let lastStudiedAt: Date | null = null;
  let resume: T | undefined;
  let lessonQuiz: T | undefined;
  let completedLessons = 0;
  for (const lesson of lessons) {
    if (lesson.lastAt && (!lastStudiedAt || lesson.lastAt > lastStudiedAt))
      lastStudiedAt = lesson.lastAt;
    if (lesson.completedAt) {
      completedLessons++;
      if (!lessonQuiz && outstanding.has(lesson.id)) lessonQuiz = lesson;
    } else if (!resume || (lesson.lastAt && (!resume.lastAt || lesson.lastAt > resume.lastAt))) {
      resume = lesson;
    }
  }
  const totalLessons = lessons.length;
  const summary = {
    completedLessons,
    totalLessons,
    percent: totalLessons ? Math.floor((completedLessons * 100) / totalLessons) : 0,
    completed: totalLessons > 0 && !resume && !lessonQuiz && !outstanding.has(null),
    resumeLessonId: resume?.id ?? null,
  };
  return { summary, lastStudiedAt: lastStudiedAt?.toISOString() ?? null, resume, lessonQuiz };
}
