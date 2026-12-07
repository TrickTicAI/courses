'use client';
import {
  type InterfaceLocale,
  direction,
  languageName,
  localeCodes,
} from '../../../platform/i18n/locales';
import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import {
  Alert,
  Button,
  Field,
  FieldLabel,
  Fieldset,
  FieldsetLegend,
  FormRow,
  Input,
  LinkButton,
  Radio,
  RadioGroup,
  Panel,
  RadioCard,
  EmptyState,
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
  Textarea,
  art,
} from '@platform/ui';
import { api } from '../../../platform/http/client';
import { call, origin } from '../../../platform/http/browser';
import type { Draft } from '../model';
type Task = 'outline' | 'lesson' | 'quiz' | 'translate';
export type WritingProps = {
  locale: InterfaceLocale;
  language: InterfaceLocale;
  courseId: string;
  isDraft: boolean;
  owner: boolean;
  lessons: { id: string; title: string }[];
};
export function WritingPanel({
  locale,
  language,
  courseId,
  isDraft,
  owner,
  lessons,
}: WritingProps) {
  const t = useTranslations('ai-writing'),
    [task, setTask] = useState<Task>('outline'),
    [notes, setNotes] = useState(''),
    [lesson, setLesson] = useState('');
  const [result, setResult] = useState<{ revision: number; draft: Draft } | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const client = () => api(origin()).api.admin['ai-writing'];
  const [configured, setConfigured] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    void call(client().status.$get()).then((r) => {
      if (active) {
        setConfigured(r.ok && r.data.configured);
        if (!r.ok) setError(t('error'));
      }
    });
    return () => {
      active = false;
    };
  }, [t]);
  const [translationLanguage, setTranslationLanguage] = useState<InterfaceLocale>(
    language === 'en' ? 'he' : 'en',
  );
  const target = task === 'translate' ? translationLanguage : language;
  const context = {
    task,
    courseId,
    ...(lesson && task !== 'outline' ? { lessonId: lesson } : {}),
    ...(task === 'translate' ? { targetLocale: translationLanguage } : {}),
  };
  async function generate() {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const r = await call(client().generate.$post({ json: { ...context, notes } }));
      if (r.ok) setResult(r.data);
      else setError(t(r.code === 'missing_translation' ? 'missingSource' : 'error'));
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!result) return;
    setBusy(true);
    setError('');
    try {
      const r = await call(client().apply.$post({ json: { ...context, ...result } }));
      if (r.ok)
        window.location.assign(
          '/' + locale + '/admin/courses/' + courseId + (task === 'quiz' ? '?tab=quizzes' : ''),
        );
      else setError(t(r.code === 'stale_revision' ? 'stale' : 'invalid'));
    } finally {
      setBusy(false);
    }
  }
  const unavailable = !configured || !isDraft;
  const change = (index: number, field: 'heading' | 'body', value: string) =>
    setResult(
      (r) =>
        r && {
          ...r,
          draft: {
            ...r.draft,
            entries: r.draft.entries.map((e, i) => (i === index ? { ...e, [field]: value } : e)),
          },
        },
    );
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[3fr_2fr]">
      <Panel title={t('task')}>
        {configured === false && <Alert title={t('missing')} tone="info" />}
        {configured === false && owner && (
          <LinkButton className="w-fit" href={'/' + locale + '/admin/developer?tab=ai'}>
            {t('settings')}
          </LinkButton>
        )}
        {!isDraft && <Alert title={t('draftOnly')} tone="info" />}
        <RadioGroup
          aria-label={t('task')}
          value={task}
          disabled={busy}
          onValueChange={(v) => {
            setTask(v as Task);
            setLesson('');
            setResult(null);
            setError('');
          }}
          className="grid gap-3 sm:grid-cols-2"
        >
          {(['outline', 'lesson', 'quiz', 'translate'] as const).map((v) => (
            <RadioCard
              key={v}
              value={v}
              title={t(v)}
              description={t(
                {
                  outline: 'helpOutline',
                  lesson: 'helpLesson',
                  quiz: 'helpQuiz',
                  translate: 'helpTranslate',
                }[v],
              )}
            />
          ))}
        </RadioGroup>
        {task !== 'outline' && (
          <Field>
            <FieldLabel>{t(task === 'translate' ? 'translateSource' : 'lessonSource')}</FieldLabel>
            <Select
              value={lesson}
              disabled={busy}
              onValueChange={(v) => {
                setLesson(String(v ?? ''));
                setResult(null);
              }}
            >
              <SelectTrigger>
                <SelectValue>
                  {(v: string) =>
                    lessons.find((l) => l.id === v)?.title ??
                    t(
                      task === 'translate'
                        ? 'courseDetails'
                        : task === 'lesson'
                          ? 'newLesson'
                          : 'chooseLesson',
                    )
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {task === 'translate' && <SelectItem value="">{t('courseDetails')}</SelectItem>}
                {task === 'lesson' && <SelectItem value="">{t('newLesson')}</SelectItem>}
                {lessons.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
        {task === 'quiz' && !lessons.length && <p>{t('needLesson')}</p>}
        <Field>
          <FieldLabel>{t('notes')}</FieldLabel>
          <Textarea
            value={notes}
            disabled={unavailable || busy}
            maxLength={8000}
            onChange={(e) => {
              setNotes(e.target.value);
              setResult(null);
            }}
          />
        </Field>
        {task === 'translate' ? (
          <Fieldset>
            <FieldsetLegend>{t('lang')}</FieldsetLegend>
            <RadioGroup
              value={translationLanguage}
              aria-label={t('lang')}
              disabled={busy}
              onValueChange={(v) => {
                setTranslationLanguage(v as InterfaceLocale);
                setResult(null);
              }}
              className="flex gap-3"
            >
              {localeCodes.map((v) => (
                <label className="flex items-center gap-2" key={v}>
                  <Radio value={v} />
                  {languageName(v, locale)}
                </label>
              ))}
            </RadioGroup>
          </Fieldset>
        ) : (
          <p>
            {t('lang')} · {languageName(target, locale)}
          </p>
        )}
        <Button
          className="w-fit"
          variant="primary"
          art={art.book}
          disabled={unavailable || busy || (task === 'quiz' && !lesson)}
          onClick={generate}
        >
          {t(busy ? 'generating' : 'generate')}
        </Button>
        {error && <Alert tone="danger" title={error} />}
      </Panel>
      {result ? (
        <Panel title={t('review')}>
          <Field>
            <FieldLabel>{t('title')}</FieldLabel>
            <Input
              dir={direction(target)}
              value={result.draft.title}
              onChange={(e) =>
                setResult({ ...result, draft: { ...result.draft, title: e.target.value } })
              }
            />
          </Field>
          {result.draft.entries.map((entry, i) => (
            <FormRow key={i}>
              {(task === 'outline' || task === 'quiz') && (
                <Field>
                  <FieldLabel>
                    {t(task === 'outline' ? 'section' : 'question')} {i + 1}
                  </FieldLabel>
                  <Input
                    dir="auto"
                    value={entry.heading}
                    onChange={(e) => change(i, 'heading', e.target.value)}
                  />
                </Field>
              )}
              <Field>
                <FieldLabel>
                  {t(
                    {
                      outline: 'lessons',
                      lesson: 'paragraph',
                      quiz: 'answer',
                      translate: lesson ? 'translatedText' : 'description',
                    }[task],
                  )}
                </FieldLabel>
                <Textarea
                  dir="auto"
                  value={entry.body}
                  onChange={(e) => change(i, 'body', e.target.value)}
                />
              </Field>
            </FormRow>
          ))}
          <Button variant="primary" className="w-fit" disabled={busy} onClick={save}>
            {t('save')}
          </Button>
        </Panel>
      ) : (
        <Panel className="lg:sticky lg:top-6">
          <EmptyState art={art.book} title={t('draftEmpty')} description={t('draftEmptyText')} />
        </Panel>
      )}
    </div>
  );
}
