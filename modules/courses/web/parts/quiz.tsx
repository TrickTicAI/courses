'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { ListChecks, RotateCcw } from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Field,
  FieldLabel,
  Fieldset,
  FieldsetLegend,
  Input,
  Radio,
  RadioGroup,
  art,
  toast,
} from '@platform/ui';
import type { Locale } from '../../server/content';
import { call, newId, useErrorText } from '../lib/client';

export type Attempt = { id: string; correct: number; total: number; score: number; passed: boolean; version: number; createdAt: string };
export type LearnerQuiz = {
  id: string;
  version: number;
  lessonId: string | null;
  title: string;
  required: boolean;
  passMark: number;
  attemptLimit: number;
  attempts: Attempt[];
  questions: { id: string; type: 'choice' | 'multiple' | 'boolean' | 'short'; prompt: string; options: { id: string; label: string }[] }[];
};
type Answer = string | boolean | string[];

/**
 * A quiz for the learner: its questions, one submission at a time, the result
 * with the score and the pass mark, and another try while attempts remain.
 */
export function QuizCard({ quiz, locale, onPassed }: { quiz: LearnerQuiz; locale: Locale; onPassed?: (attempt: Attempt) => void }) {
  const t = useTranslations('courses.quiz');
  const errorText = useErrorText();
  const [answers, setAnswers] = React.useState<Record<string, Answer>>({});
  const [history, setHistory] = React.useState(quiz.attempts.filter((a) => a.version === quiz.version));
  const [result, setResult] = React.useState<Attempt | null>(null);
  const [pending, setPending] = React.useState(false);
  const [confirmEmpty, setConfirmEmpty] = React.useState(false);
  const requestId = React.useRef(newId());
  const used = history.length;
  const best = history.reduce((b, a) => Math.max(b, a.score), -1);
  const passed = history.some((a) => a.passed);
  const left = quiz.attemptLimit - used;
  const formRef = React.useRef<HTMLFormElement>(null);
  const unanswered = quiz.questions.filter((q) => {
    const a = answers[q.id];
    return a === undefined || a === '' || (Array.isArray(a) && !a.length);
  }).length;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (unanswered && !confirmEmpty) {
      setConfirmEmpty(true);
      return;
    }
    setPending(true);
    try {
      const payload = Object.fromEntries(
        Object.entries(answers).filter(([, a]) => !(a === '' || (Array.isArray(a) && !a.length))),
      );
      const attempt = await call<Attempt>('POST', `/api/courses/quizzes/${quiz.id}/attempts?locale=${locale}`, {
        requestId: requestId.current,
        version: quiz.version,
        answers: payload,
      });
      requestId.current = newId();
      setHistory((h) => [attempt, ...h.filter((x) => x.id !== attempt.id)]);
      setResult(attempt);
      setConfirmEmpty(false);
      toast[attempt.passed ? 'success' : 'info'](t('submitted'));
      if (attempt.passed) onPassed?.(attempt);
      formRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setPending(false);
    }
  }

  const showForm = !result && left > 0;
  return (
    <Card className="gap-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-start gap-3">
        <img src={art.quiz} alt="" aria-hidden className="size-12 shrink-0 object-contain" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 className="text-lg font-semibold text-fg">{quiz.title}</h2>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-3">
            <span>{t('passMark', { mark: quiz.passMark })}</span>
            <span>{t('attempts', { used, limit: quiz.attemptLimit })}</span>
            {best >= 0 ? <span>{t('best', { score: best })}</span> : null}
          </p>
        </div>
        {quiz.required && !passed && !result?.passed ? <Badge tone="brand">{t('required')}</Badge> : null}
      </div>

      {result ? (
        <Alert
          tone={result.passed ? 'success' : 'warning'}
          title={result.passed ? t('passed', { score: result.score }) : t('failed', { score: result.score, mark: quiz.passMark })}
          action={
            !result.passed && left > 0 ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setResult(null);
                  setAnswers({});
                }}
              >
                <RotateCcw aria-hidden />
                {t('retry')}
              </Button>
            ) : undefined
          }
        >
          {t('result', { correct: result.correct, total: result.total })}
        </Alert>
      ) : null}
      {!result && passed ? <Alert tone="success" title={t('passed', { score: best })} /> : null}
      {!result && left <= 0 && !passed ? <Alert tone="warning" title={t('noAttemptsLeft')}>{t('noAttemptsLeftText')}</Alert> : null}

      {showForm && !passed ? (
        <form ref={formRef} onSubmit={submit} className="flex flex-col gap-6">
          {quiz.questions.map((q, i) => (
            <Fieldset key={q.id} className="gap-3 border-t border-line pt-5 first:border-t-0 first:pt-0">
              <FieldsetLegend className="flex flex-col gap-1">
                <span className="text-sm font-normal text-fg-3">{t('question', { n: i + 1 })}</span>
                <span>{q.prompt}</span>
              </FieldsetLegend>
              {q.type === 'choice' ? (
                <RadioGroup
                  aria-label={q.prompt}
                  value={(answers[q.id] as string) ?? ''}
                  onValueChange={(v) => setAnswers((a) => ({ ...a, [q.id]: String(v) }))}
                >
                  {q.options.map((o) => (
                    <label key={o.id} className="flex items-start gap-3 rounded-md border border-line px-3 py-2.5 text-base text-fg hover:bg-surface-2 has-data-checked:border-brand has-data-checked:bg-brand-soft">
                      <Radio value={o.id} />
                      {o.label}
                    </label>
                  ))}
                </RadioGroup>
              ) : null}
              {q.type === 'multiple' ? (
                <div className="flex flex-col gap-3" role="group" aria-label={`${q.prompt} — ${t('chooseAll')}`}>
                  <p className="text-sm text-fg-3">{t('chooseAll')}</p>
                  {q.options.map((o) => {
                    const chosen = (answers[q.id] as string[] | undefined) ?? [];
                    return (
                      <label key={o.id} className="flex items-start gap-3 rounded-md border border-line px-3 py-2.5 text-base text-fg hover:bg-surface-2 has-data-checked:border-brand has-data-checked:bg-brand-soft">
                        <Checkbox
                          checked={chosen.includes(o.id)}
                          onCheckedChange={(v) =>
                            setAnswers((a) => ({ ...a, [q.id]: v ? [...chosen, o.id] : chosen.filter((x) => x !== o.id) }))
                          }
                        />
                        {o.label}
                      </label>
                    );
                  })}
                </div>
              ) : null}
              {q.type === 'boolean' ? (
                <RadioGroup
                  aria-label={q.prompt}
                  value={answers[q.id] === undefined ? '' : String(answers[q.id])}
                  onValueChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v === 'true' }))}
                  className="flex-row gap-3"
                >
                  {(['true', 'false'] as const).map((v) => (
                    <label key={v} className="flex flex-1 items-center gap-3 rounded-md border border-line px-3 py-2.5 text-base text-fg hover:bg-surface-2 has-data-checked:border-brand has-data-checked:bg-brand-soft">
                      <Radio value={v} />
                      {t(v)}
                    </label>
                  ))}
                </RadioGroup>
              ) : null}
              {q.type === 'short' ? (
                <Field>
                  <FieldLabel className="sr-only">{t('answer')}</FieldLabel>
                  <Input
                    value={(answers[q.id] as string) ?? ''}
                    onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
                    maxLength={500}
                    placeholder={t('answer')}
                  />
                </Field>
              ) : null}
            </Fieldset>
          ))}
          {confirmEmpty && unanswered ? <Alert tone="warning" title={t('unanswered', { count: unanswered })} /> : null}
          <Button type="submit" variant="primary" size="lg" className="self-start max-sm:w-full" disabled={pending} art={art.quiz}>
            <ListChecks aria-hidden />
            {t('submit')}
          </Button>
        </form>
      ) : null}
    </Card>
  );
}
