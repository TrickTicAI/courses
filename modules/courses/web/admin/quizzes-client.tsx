'use client';

import { direction } from '../../../../platform/i18n/locales';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { ArrowLeft, ListChecks, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Field,
  FieldDescription,
  FieldInline,
  FieldLabel,
  Fieldset,
  FieldsetLegend,
  Form,
  FormActions,
  FormRow,
  FormSection,
  IconButton,
  Input,
  Radio,
  RadioGroup,
  Panel,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Tab,
  Tabs,
  TabsList,
  Textarea,
  art,
  toast,
} from '@platform/ui';
import type { Locale } from '../../server/content';
import type { QuizInput } from '../../server/quiz-schema';
import { call, newId, useErrorText } from '../lib/client';
import { LOCALES, lessonTitle, pick, type Tree } from './curriculum-store';

type Quiz = QuizInput & { id: string; version: number };
type Question = QuizInput['questions'][number];
type Copy = Partial<Record<Locale, string>>;
type Draft = Omit<QuizInput, 'courseId'> & { id?: string; version?: number };

const option = (): { id: string; label: Copy } => ({ id: newId(), label: {} });

function blankQuestion(type: Question['type'], prompt: Copy = {}): Question {
  switch (type) {
    case 'choice': {
      const options = [option(), option()];
      return { id: newId(), type, prompt, options, correct: '' };
    }
    case 'multiple':
      return { id: newId(), type, prompt, options: [option(), option(), option()], correct: [] };
    case 'boolean':
      return { id: newId(), type, prompt, correct: true };
    case 'short':
      return { id: newId(), type, prompt, accepted: [] };
  }
}

/** Keeps the prompt and, between the two choice kinds, the answers when the kind changes. */
function retype(q: Question, type: Question['type']): Question {
  if (q.type === type) return q;
  const next = blankQuestion(type, q.prompt);
  if ((q.type === 'choice' || q.type === 'multiple') && (next.type === 'choice' || next.type === 'multiple')) {
    next.options = q.options;
    if (next.type === 'choice') next.correct = Array.isArray(q.correct) ? (q.correct[0] ?? '') : q.correct;
    else next.correct = Array.isArray(q.correct) ? q.correct : q.correct ? [q.correct] : [];
  }
  return { ...next, id: q.id };
}

const clean = (c: Copy): Copy => Object.fromEntries(LOCALES.flatMap((l) => (c[l]?.trim() ? [[l, c[l]!.trim()]] : [])));

function QuizEditor({
  tree,
  locale,
  initial,
  onSaved,
  onCancel,
}: {
  tree: Tree;
  locale: Locale;
  initial: Draft;
  onSaved: (quiz: Quiz) => void;
  onCancel: () => void;
}) {
  const t = useTranslations('courses.admin');
  const tq = useTranslations('courses.quiz');
  const errorText = useErrorText();
  const [draft, setDraft] = React.useState<Draft>(initial);
  const [lang, setLang] = React.useState<Locale>(tree.defaultLocale);
  const [problem, setProblem] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const lessons = tree.sections.flatMap((s) => s.lessons);
  const items = [
    { value: 'course', label: t('quizzes.wholeCourse') },
    ...lessons.map((l) => ({ value: l.id, label: lessonTitle(l, locale, tree.defaultLocale) })),
  ];
  const dir = direction(lang);
  const setQ = (i: number, change: (q: Question) => Question) =>
    setDraft((d) => ({ ...d, questions: d.questions.map((q, j) => (j === i ? change(q) : q)) }));
  const ph = (c: Copy) => (lang === tree.defaultLocale ? undefined : c[tree.defaultLocale]);

  function validate(): string | null {
    for (const [i, q] of draft.questions.entries()) {
      const n = i + 1;
      const texts = [q.prompt, ...('options' in q ? q.options.map((o) => o.label) : [])];
      if (texts.some((c) => !c.en?.trim() && !c.he?.trim())) return t('quizzes.needsText', { n, language: t(`languages.${tree.defaultLocale}`) });
      if (q.type === 'choice' && !q.options.some((o) => o.id === q.correct)) return t('quizzes.needsCorrect', { n });
      if (q.type === 'multiple' && !q.correct.length) return t('quizzes.needsCorrect', { n });
      if (q.type === 'short' && !q.accepted.length) return t('quizzes.needsCorrect', { n });
    }
    return null;
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const issue = validate();
    setProblem(issue);
    if (issue) return;
    setPending(true);
    const input: QuizInput = {
      courseId: tree.id,
      lessonId: draft.lessonId,
      titles: clean(draft.titles),
      required: draft.required,
      passMark: draft.passMark,
      attemptLimit: draft.attemptLimit,
      questions: draft.questions.map((q) => ({
        ...q,
        prompt: clean(q.prompt),
        ...('options' in q ? { options: q.options.map((o) => ({ ...o, label: clean(o.label) })) } : {}),
      })) as Question[],
    };
    try {
      const saved = draft.id
        ? await call<{ id: string; version: number }>('PUT', `/api/admin/courses/quizzes/${draft.id}`, { ...input, version: draft.version })
        : await call<{ id: string; version: number }>('POST', '/api/admin/courses/quizzes', input);
      toast.success(t('quizzes.saved'));
      onSaved({ ...input, ...saved });
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setPending(false);
    }
  }

  return (
    <Form onSubmit={save}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          <ArrowLeft aria-hidden className="icon-dir" />
          {t('quizzes.back')}
        </Button>
        <Tabs value={lang} onValueChange={(v) => setLang(v as Locale)}>
          <TabsList aria-label={t('language')}>
            {LOCALES.map((l) => (
              <Tab key={l} value={l}>
                {t(`languages.${l}`)}
                {l === tree.defaultLocale ? <Badge tone="brand">{t('defaultBadge')}</Badge> : null}
              </Tab>
            ))}
          </TabsList>
        </Tabs>
      </div>
      <FormSection title={t('quizzes.settings')}>
        <Field>
          <FieldLabel>{t('quizzes.titleLabel')}</FieldLabel>
          <Input
            value={draft.titles[lang] ?? ''}
            placeholder={ph(draft.titles)}
            onChange={(e) => setDraft((d) => ({ ...d, titles: { ...d.titles, [lang]: e.target.value } }))}
            required={!draft.titles.en && !draft.titles.he}
            maxLength={200}
            dir={dir}
            lang={lang}
          />
        </Field>
        <Field>
          <FieldLabel>{t('quizzes.attachedTo')}</FieldLabel>
          <Select
            items={items}
            value={draft.lessonId ?? 'course'}
            onValueChange={(v) => setDraft((d) => ({ ...d, lessonId: v === 'course' || !v ? null : String(v) }))}
          >
            <SelectTrigger className="sm:max-w-md">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {items.map((i) => (
                <SelectItem key={i.value} value={i.value}>
                  {i.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <FormRow>
          <Field>
            <FieldLabel>{t('quizzes.passMark')}</FieldLabel>
            <Input
              type="number"
              min={1}
              max={100}
              value={draft.passMark}
              onChange={(e) => setDraft((d) => ({ ...d, passMark: Math.max(1, Math.min(100, Number(e.target.value) || 1)) }))}
              className="num"
            />
          </Field>
          <Field>
            <FieldLabel>{t('quizzes.attemptLimit')}</FieldLabel>
            <Input
              type="number"
              min={1}
              max={100}
              value={draft.attemptLimit}
              onChange={(e) => setDraft((d) => ({ ...d, attemptLimit: Math.max(1, Math.min(100, Number(e.target.value) || 1)) }))}
              className="num"
            />
          </Field>
        </FormRow>
        <FieldInline className="items-center justify-between rounded-lg border border-line p-4">
          <div className="flex flex-col gap-0.5">
            <FieldLabel>{t('quizzes.requiredLabel')}</FieldLabel>
            <FieldDescription>{t('quizzes.requiredHint')}</FieldDescription>
          </div>
          <Switch checked={draft.required} onCheckedChange={(v) => setDraft((d) => ({ ...d, required: v }))} />
        </FieldInline>
      </FormSection>

      {draft.questions.map((q, i) => {
        const n = i + 1;
        const typeItems = (['choice', 'multiple', 'boolean', 'short'] as const).map((v) => ({ value: v, label: t(`quizzes.types.${v}`) }));
        return (
          <FormSection key={q.id} title={t('quizzes.question', { n })}>
            <Fieldset>
              <FieldsetLegend className="sr-only">{t('quizzes.question', { n })}</FieldsetLegend>
              <div className="flex items-end gap-2">
                <Field className="flex-1">
                  <FieldLabel>{t('quizzes.type')}</FieldLabel>
                  <Select items={typeItems} value={q.type} onValueChange={(v) => setQ(i, (x) => retype(x, v as Question['type']))}>
                    <SelectTrigger className="sm:max-w-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {typeItems.map((it) => (
                        <SelectItem key={it.value} value={it.value}>
                          {it.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                {draft.questions.length > 1 ? (
                  <IconButton
                    label={t('quizzes.removeQuestion', { n })}
                    onClick={() => setDraft((d) => ({ ...d, questions: d.questions.filter((_, j) => j !== i) }))}
                  >
                    <Trash2 aria-hidden />
                  </IconButton>
                ) : null}
              </div>
              <Field>
                <FieldLabel>{t('quizzes.prompt')}</FieldLabel>
                <Input
                  value={q.prompt[lang] ?? ''}
                  placeholder={ph(q.prompt)}
                  onChange={(e) => setQ(i, (x) => ({ ...x, prompt: { ...x.prompt, [lang]: e.target.value } }))}
                  maxLength={200}
                  dir={dir}
                  lang={lang}
                />
              </Field>
              {q.type === 'choice' || q.type === 'multiple' ? (
                <div className="flex flex-col gap-2">
                  {q.type === 'choice' ? (
                    <RadioGroup value={q.correct} onValueChange={(v) => setQ(i, (x) => ({ ...x, correct: String(v) }) as Question)} aria-label={t('quizzes.correctAnswer')} className="gap-2">
                      {q.options.map((o, k) => (
                        <div key={o.id} className="flex items-center gap-3">
                          <label className="flex shrink-0 items-center gap-2 text-sm text-fg-2">
                            <Radio value={o.id} aria-label={`${t('quizzes.correct')}: ${t('quizzes.option', { n: k + 1 })}`} />
                            <span className="max-sm:sr-only">{t('quizzes.correct')}</span>
                          </label>
                          <OptionInput q={q} k={k} lang={lang} dir={dir} ph={ph} setQ={(c) => setQ(i, c)} />
                        </div>
                      ))}
                    </RadioGroup>
                  ) : (
                    q.options.map((o, k) => (
                      <div key={o.id} className="flex items-center gap-3">
                        <label className="flex shrink-0 items-center gap-2 text-sm text-fg-2">
                          <Checkbox
                            checked={q.correct.includes(o.id)}
                            onCheckedChange={(v) =>
                              setQ(i, (x) =>
                                x.type === 'multiple' ? { ...x, correct: v ? [...x.correct, o.id] : x.correct.filter((c) => c !== o.id) } : x,
                              )
                            }
                            aria-label={`${t('quizzes.correct')}: ${t('quizzes.option', { n: k + 1 })}`}
                          />
                          <span className="max-sm:sr-only">{t('quizzes.correct')}</span>
                        </label>
                        <OptionInput q={q} k={k} lang={lang} dir={dir} ph={ph} setQ={(c) => setQ(i, c)} />
                      </div>
                    ))
                  )}
                  {q.options.length < 20 ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-fit"
                      onClick={() => setQ(i, (x) => ('options' in x ? { ...x, options: [...x.options, option()] } : x))}
                    >
                      <Plus aria-hidden />
                      {t('quizzes.addOption')}
                    </Button>
                  ) : null}
                </div>
              ) : null}
              {q.type === 'boolean' ? (
                <Field>
                  <FieldLabel>{t('quizzes.correctAnswer')}</FieldLabel>
                  <RadioGroup value={q.correct ? 'true' : 'false'} onValueChange={(v) => setQ(i, (x) => ({ ...x, correct: v === 'true' }) as Question)} className="flex gap-6">
                    {(['true', 'false'] as const).map((v) => (
                      <label key={v} className="flex items-center gap-2 text-base text-fg">
                        <Radio value={v} />
                        {tq(v)}
                      </label>
                    ))}
                  </RadioGroup>
                </Field>
              ) : null}
              {q.type === 'short' ? (
                <Field>
                  <FieldLabel>{t('quizzes.accepted')}</FieldLabel>
                  <Textarea
                    rows={3}
                    defaultValue={q.accepted.join('\n')}
                    onChange={(e) =>
                      setQ(i, (x) =>
                        x.type === 'short' ? { ...x, accepted: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 50) } : x,
                      )
                    }
                  />
                  <FieldDescription>{t('quizzes.acceptedHint')}</FieldDescription>
                </Field>
              ) : null}
            </Fieldset>
          </FormSection>
        );
      })}

      <div className="flex flex-col gap-4">
        {draft.questions.length < 100 ? (
          <Button variant="secondary" className="w-fit" onClick={() => setDraft((d) => ({ ...d, questions: [...d.questions, blankQuestion('choice')] }))}>
            <Plus aria-hidden />
            {t('quizzes.addQuestion')}
          </Button>
        ) : null}
        {problem ? <p role="alert" className="text-base text-danger">{problem}</p> : null}
        <FormActions>
          <Button variant="ghost" onClick={onCancel}>
            {t('cancel')}
          </Button>
          <Button type="submit" variant="primary" disabled={pending} art={art.quiz}>
            {t('save')}
          </Button>
        </FormActions>
      </div>
    </Form>
  );
}

function OptionInput({
  q,
  k,
  lang,
  dir,
  ph,
  setQ,
}: {
  q: Extract<Question, { type: 'choice' | 'multiple' }>;
  k: number;
  lang: Locale;
  dir: 'rtl' | 'ltr';
  ph: (c: Copy) => string | undefined;
  setQ: (change: (q: Question) => Question) => void;
}) {
  const t = useTranslations('courses.admin.quizzes');
  const o = q.options[k]!;
  return (
    <>
      <Input
        aria-label={t('option', { n: k + 1 })}
        value={o.label[lang] ?? ''}
        placeholder={ph(o.label) ?? t('option', { n: k + 1 })}
        onChange={(e) =>
          setQ((x) => ('options' in x ? { ...x, options: x.options.map((p, j) => (j === k ? { ...p, label: { ...p.label, [lang]: e.target.value } } : p)) } : x))
        }
        maxLength={200}
        dir={dir}
        lang={lang}
        className="flex-1"
      />
      {q.options.length > 2 ? (
        <IconButton
          label={t('removeOption', { n: k + 1 })}
          onClick={() =>
            setQ((x) => {
              if (!('options' in x)) return x;
              const options = x.options.filter((_, j) => j !== k);
              if (x.type === 'choice') return { ...x, options, correct: x.correct === o.id ? '' : x.correct };
              return { ...x, options, correct: x.correct.filter((c) => c !== o.id) };
            })
          }
        >
          <X aria-hidden />
        </IconButton>
      ) : null}
    </>
  );
}

export function QuizManager({ locale, tree, initial }: { locale: Locale; tree: Tree; initial: Quiz[] }) {
  const t = useTranslations('courses.admin');
  const errorText = useErrorText();
  const [quizzes, setQuizzes] = React.useState(initial);
  const [editing, setEditing] = React.useState<Draft | null>(null);
  const [deleting, setDeleting] = React.useState<Quiz | null>(null);
  const lessons = new Map(tree.sections.flatMap((s) => s.lessons).map((l) => [l.id, lessonTitle(l, locale, tree.defaultLocale)]));
  const quizTitle = (q: { titles: Copy }) => pick(q.titles, locale, tree.defaultLocale);

  if (editing)
    return (
      <QuizEditor
        tree={tree}
        locale={locale}
        initial={editing}
        onCancel={() => setEditing(null)}
        onSaved={(quiz) => {
          setQuizzes((qs) => (qs.some((q) => q.id === quiz.id) ? qs.map((q) => (q.id === quiz.id ? quiz : q)) : [...qs, quiz]));
          setEditing(null);
        }}
      />
    );

  return (
    <Panel
      flush
      icon={<ListChecks />}
      title={t('quizzes.title')}
      count={quizzes.length}
      action={
        <Button
          variant="secondary"
          onClick={() =>
            setEditing({ lessonId: null, titles: {}, required: true, passMark: 70, attemptLimit: 3, questions: [blankQuestion('choice')] })
          }
        >
          <Plus aria-hidden />
          {t('quizzes.new')}
        </Button>
      }
    >
      {quizzes.length ? (
        <ul>
            {quizzes.map((q) => (
              <li key={q.id} className="flex items-center gap-3 border-b border-line px-5 py-3 last:border-b-0">
                <ListChecks aria-hidden className="size-5 shrink-0 text-fg-3" />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span dir="auto" className="truncate text-base font-medium text-fg">{quizTitle(q)}</span>
                  <span className="truncate text-sm text-fg-3">
                    {q.lessonId ? lessons.get(q.lessonId) : t('quizzes.wholeCourse')} · {t('quizzes.questions', { count: q.questions.length })}
                  </span>
                </div>
                <Badge tone={q.required ? 'brand' : 'neutral'}>{q.required ? t('quizzes.required') : t('quizzes.optional')}</Badge>
                <IconButton label={`${t('quizzes.edit')}: ${quizTitle(q)}`} onClick={() => setEditing(q)}>
                  <Pencil aria-hidden />
                </IconButton>
                <IconButton label={`${t('quizzes.delete')}: ${quizTitle(q)}`} onClick={() => setDeleting(q)}>
                  <Trash2 aria-hidden />
                </IconButton>
              </li>
            ))}
          </ul>
      ) : (
        <EmptyState art={art.quiz} title={t('quizzes.empty')} description={t('quizzes.emptyText')} />
      )}
      {deleting ? (
        <Dialog open onOpenChange={(o) => !o && setDeleting(null)}>
          <DialogContent size="sm">
            <DialogHeader>
              <DialogTitle>{t('quizzes.deleteTitle', { title: quizTitle(deleting) })}</DialogTitle>
              <DialogDescription>{t('quizzes.deleteText')}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="danger"
                size="lg"
                block
                onClick={async () => {
                  try {
                    await call('DELETE', `/api/admin/courses/quizzes/${deleting.id}?version=${deleting.version}`);
                    setQuizzes((qs) => qs.filter((x) => x.id !== deleting.id));
                    toast.success(t('quizzes.deleted'));
                  } catch (e) {
                    toast.error(errorText(e));
                  }
                  setDeleting(null);
                }}
              >
                <Trash2 aria-hidden />
                {t('quizzes.delete')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </Panel>
  );
}
