'use client';
import { useTranslations } from 'next-intl';
import { Badge, Card, LinkButton, Ltr, Section } from '@platform/ui';
import { SaveForm, TextField, str } from './form';
export type Submission = {
  id: string;
  attempt: number;
  lessonId: string;
  userId: string;
  name: string;
  body: string;
  link: string | null;
  files: { id: string; name: string }[];
  state: 'pending' | 'failed' | 'passed' | 'superseded';
  feedback: string | null;
  score: number | null;
};
export function SubmissionCard({ entry, children }: { entry: Submission; children?: React.ReactNode }) {
  const t = useTranslations('learning');
  return (
    <Card className="flex flex-col gap-3 p-4">
      <h3 className="font-semibold">
        {entry.name} · {t('attempt', { n: entry.attempt })}
      </h3>
      <Badge
        className="w-fit"
        tone={entry.state === 'passed' ? 'success' : entry.state === 'failed' ? 'warning' : 'info'}
      >
        {t(entry.state)}
      </Badge>
      {entry.body ? <p className="whitespace-pre-wrap break-words">{entry.body}</p> : null}
      {entry.link ? (
        <LinkButton href={entry.link} target="_blank" rel="noopener noreferrer" variant="link">
          {t('showOriginal')}
        </LinkButton>
      ) : null}
      {entry.files.map((f) => (
        <LinkButton key={f.id} href={'/api/assignments/files/' + f.id} download variant="link">
          <Ltr>{f.name}</Ltr>
        </LinkButton>
      ))}
      {entry.feedback ? (
        <p>
          {t('feedback')} · {entry.feedback}
        </p>
      ) : null}
      {entry.score !== null ? (
        <p>
          {t('score')} · {entry.score}
        </p>
      ) : null}
      {children}
    </Card>
  );
}
export function LearnerAssignment({
  lessonId,
  prompt,
  required,
  entries,
}: {
  lessonId: string;
  prompt: string;
  required: boolean;
  entries: Submission[];
}) {
  const t = useTranslations('learning');
  return (
    <Section id="assignment" title={t('assignment')}>
      <div className="flex flex-col gap-4">
        <p className="whitespace-pre-wrap">{prompt}</p>
        {required ? <Badge className="w-fit">{t('required')}</Badge> : null}
        {entries.map((e) => (
          <SubmissionCard entry={e} key={e.id} />
        ))}
        {entries[0]?.state !== 'passed' ? (
          <SaveForm
            path="assignments/submit"
            label={t('submit')}
            clear
            payload={async (f) => {
              const attachments = f
                .getAll('files')
                .filter((v): v is File => v instanceof File && !!v.name);
              if (attachments.length > 4 || attachments.reduce((n, v) => n + v.size, 0) > 524288)
                throw Error('fileLimit');
              const body = str(f, 'answer'),
                link = str(f, 'link') || null;
              if (!body && !link && !attachments.length) throw Error('requiredFile');
              const files = await Promise.all(
                attachments.map(async (file) => ({
                  name: file.name,
                  data: await new Promise<string>((resolve, reject) => {
                    const r = new FileReader();
                    r.onload = () => resolve(String(r.result).split(',')[1]);
                    r.onerror = reject;
                    r.readAsDataURL(file);
                  }),
                })),
              );
              return { lessonId, submission: { body, link, files } };
            }}
          >
            <TextField name="answer" label={t('answer')} area maxLength={16000} />
            <TextField name="link" label={t('link')} type="url" />
            <TextField name="files" label={t('files')} type="file" multiple />
          </SaveForm>
        ) : null}
      </div>
    </Section>
  );
}
