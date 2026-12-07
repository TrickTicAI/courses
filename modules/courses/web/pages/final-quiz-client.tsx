'use client';

import { useRouter } from 'next/navigation';
import type { Locale } from '../../server/content';
import { QuizCard, type LearnerQuiz } from '../parts/quiz';

/** Course quizzes; passing one refreshes the page so a new certificate shows at once. */
export function QuizList({ locale, quizzes }: { locale: Locale; quizzes: LearnerQuiz[] }) {
  const router = useRouter();
  return (
    <div className="flex flex-col gap-6">
      {quizzes.map((quiz) => (
        <QuizCard key={quiz.id} quiz={quiz} locale={locale} onPassed={() => router.refresh()} />
      ))}
    </div>
  );
}
