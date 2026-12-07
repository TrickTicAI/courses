'use client';
import { useTranslations } from 'next-intl';
import { Badge, Card, Section } from '@platform/ui';
import { Action, SaveForm, TextField, str } from './form';
export type Comment = {
  id: string;
  parentId: string | null;
  name: string | null;
  body: string | null;
  mine: boolean;
  moderator: boolean;
  hidden: boolean;
  reported: boolean;
  instructor: boolean;
};
export function Discussion({ lessonId, rows }: { lessonId: string; rows: Comment[] }) {
  const t = useTranslations('learning');
  function compose(parentId: string | null) {
    return (
      <SaveForm
        path="discussions/post"
        clear
        secondary
        label={t(parentId ? 'reply' : 'post')}
        payload={(f) => ({ lessonId, parentId, body: str(f, 'body') })}
      >
        <TextField
          name="body"
          label={t(parentId ? 'newReply' : 'newComment')}
          required
          area
          maxLength={8000}
        />
      </SaveForm>
    );
  }
  function show(row: Comment) {
    const base = { id: row.id, lessonId };
    return (
      <article key={row.id} className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {row.name ? <strong>{row.name}</strong> : null}
          {row.name && row.instructor ? <Badge>{t('instructor')}</Badge> : null}
          {row.reported ? <Badge tone="warning">{t('reported')}</Badge> : null}
          {row.hidden && row.moderator ? <Badge>{t('hidden')}</Badge> : null}
        </div>
        <p className="whitespace-pre-wrap break-words">{row.body ?? t('removed')}</p>
        {row.body ? (
          <div className="flex flex-wrap gap-3">
            {!row.parentId && !row.hidden ? (
              <details>
                <summary>{t('reply')}</summary>
                {compose(row.id)}
              </details>
            ) : null}
            {row.mine ? (
              <>
                <details>
                  <summary>{t('edit')}</summary>
                  <SaveForm
                    path="discussions/comment"
                    label={t('save')}
                    payload={(f) => ({ ...base, action: 'edit', body: str(f, 'body') })}
                  >
                    <TextField
                      label={t('comment')}
                      name="body"
                      defaultValue={row.body}
                      required
                      area
                      maxLength={8000}
                    />
                  </SaveForm>
                </details>
                <Action
                  path="discussions/comment"
                  label={t('remove')}
                  danger
                  data={{ ...base, action: 'delete' }}
                />
              </>
            ) : (
              <Action
                path="discussions/comment"
                label={t('report')}
                data={{ ...base, action: 'report' }}
              />
            )}
            {row.moderator ? (
              <Action
                path="discussions/comment"
                label={t(row.hidden ? 'restore' : 'hide')}
                data={{ ...base, action: row.hidden ? 'restore' : 'hide' }}
              />
            ) : null}
          </div>
        ) : null}
      </article>
    );
  }
  return (
    <Section title={t('discussion')}>
      <div className="flex flex-col gap-4">
        {compose(null)}
        {rows
          .filter((r) => !r.parentId)
          .map((root) => (
            <Card key={root.id} className="flex flex-col gap-4 p-4">
              {show(root)}
              {rows
                .filter((r) => r.parentId === root.id)
                .map((r) => (
                  <div key={r.id} className="border-s border-line ps-4">
                    {show(r)}
                  </div>
                ))}
            </Card>
          ))}
      </div>
    </Section>
  );
}
