'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { CalendarClock, ClipboardCheck, SlidersHorizontal } from 'lucide-react';
import {
  Alert,
  Button,
  Checkbox,
  Field,
  FieldGrid,
  FieldLabel,
  Fieldset,
  FieldsetLegend,
  InfoTip,
  Input,
  Panel,
  Switch,
  Textarea,
} from '@platform/ui';
import { str } from './form';
import { Pick, type Option } from './pick';
import { useSend } from './owner-kit';

/** A titled part of the settings form, under a hairline after the first. */
function Part({ icon, title, info, children }: { icon: React.ReactNode; title: string; info?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-line not-first:border-t not-first:pt-5">
      <h3 className="flex items-center gap-2 text-base font-semibold text-fg">
        <span aria-hidden className="flex text-fg-3 [&_svg]:size-4">
          {icon}
        </span>
        {title}
        {info ? <InfoTip about={title}>{info}</InfoTip> : null}
      </h3>
      {children}
    </section>
  );
}

/**
 * One form for a lesson or chapter: when it opens and what comes first, and (for a lesson) its
 * assignment. One save at the panel's foot sends both.
 */
export function LessonSettings({
  courseId,
  target,
  targetId,
  rule,
  earlier,
  quizzes,
  task,
}: {
  courseId: string;
  target: 'lesson' | 'section';
  targetId: string;
  rule?: {
    opensAt: string | null;
    afterDays: number | null;
    requiredLessons: string[];
    requiredQuiz: string | null;
  };
  earlier: Option[];
  quizzes: Option[];
  /** The lesson's assignment, when it has one; leave out for a chapter. */
  task?: { prompt: string; required: boolean } | null;
}) {
  const t = useTranslations('learning');
  const send = useSend();
  const [mode, setMode] = React.useState(
    rule?.opensAt ? 'fixed' : rule?.afterDays != null ? 'relative' : 'immediate',
  );
  const [required, setRequired] = React.useState(task?.required ?? false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const requiredId = React.useId();
  const lesson = target === 'lesson';

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const f = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    const release = {
      courseId,
      rule: {
        target,
        targetId,
        opensAt: mode === 'fixed' ? new Date(str(f, 'date') + 'Z').toISOString() : null,
        afterDays: mode === 'relative' ? Number(str(f, 'days')) : null,
        requiredLessons: f.getAll('earlier'),
        requiredQuiz: str(f, 'quiz') || null,
      },
    };
    const assignment = lesson && (str(f, 'prompt') || task);
    let ok = await send('release-rules/save', release, assignment ? '' : undefined);
    // A lesson without instructions has no assignment: only save one once it is written.
    if (ok && assignment)
      ok = await send('assignments/task', { lessonId: targetId, task: { prompt: str(f, 'prompt'), required } });
    if (!ok) setError(t('failedSave'));
    setBusy(false);
  }

  return (
    <form onSubmit={submit}>
      <Panel
        title={t(lesson ? 'lessonSettings' : 'chapterSettings')}
        icon={<SlidersHorizontal aria-hidden />}
        footer={
          <Button type="submit" variant="primary" disabled={busy}>
            {t('save')}
          </Button>
        }
      >
        <div className="flex flex-col gap-5">
          <Part icon={<CalendarClock />} title={t('release')} info={t('releaseInfo')}>
            <FieldGrid>
              <Pick
                name="mode"
                label={t('releaseMode')}
                value={mode}
                onChange={setMode}
                options={['immediate', 'fixed', 'relative'].map((k) => ({ value: k, label: t(k) }))}
              />
              {mode === 'fixed' ? (
                <Field>
                  <FieldLabel>{t('date')}</FieldLabel>
                  <Input
                    name="date"
                    type="datetime-local"
                    defaultValue={rule?.opensAt?.slice(0, 16)}
                    required
                    dir="ltr"
                    className="sm:max-w-64"
                  />
                </Field>
              ) : null}
              {mode === 'relative' ? (
                <Field>
                  <FieldLabel>{t('days')}</FieldLabel>
                  <Input
                    name="days"
                    type="number"
                    min={0}
                    max={3650}
                    defaultValue={rule?.afterDays ?? 0}
                    required
                    className="num w-24"
                  />
                </Field>
              ) : null}
              {quizzes.length ? (
                <Pick
                  name="quiz"
                  label={t('quiz')}
                  value={rule?.requiredQuiz ?? ''}
                  options={[{ value: '', label: t('none') }, ...quizzes]}
                />
              ) : null}
            </FieldGrid>
            {earlier.length ? (
              <Fieldset className="gap-2">
                <FieldsetLegend className="text-sm font-medium text-fg">{t('earlier')}</FieldsetLegend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {earlier.map((l) => (
                    <label
                      key={l.value}
                      className="flex min-h-10 items-center gap-3 rounded-md px-3 py-2 text-base text-fg ring-1 ring-line has-data-checked:bg-brand-soft has-data-checked:ring-brand"
                    >
                      <Checkbox
                        name="earlier"
                        value={l.value}
                        defaultChecked={rule?.requiredLessons.includes(l.value)}
                        className="mt-0"
                      />
                      <span className="min-w-0 truncate">{l.label}</span>
                    </label>
                  ))}
                </div>
              </Fieldset>
            ) : null}
          </Part>
          {lesson ? (
            <Part icon={<ClipboardCheck />} title={t('assignment')} info={t('assignmentInfo')}>
              <Field>
                <FieldLabel>{t('prompt')}</FieldLabel>
                <Textarea name="prompt" defaultValue={task?.prompt} rows={4} required={!!task} maxLength={8000} />
              </Field>
              <div className="flex min-h-10 items-center justify-between gap-3">
                <label id={requiredId} className="text-base text-fg">
                  {t('required')}
                </label>
                <Switch aria-labelledby={requiredId} checked={required} onCheckedChange={setRequired} />
              </div>
            </Part>
          ) : null}
          {error ? <Alert tone="danger" title={error} /> : null}
        </div>
      </Panel>
    </form>
  );
}
