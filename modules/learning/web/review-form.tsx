'use client';
import { useTranslations } from 'next-intl';
import { Section } from '@platform/ui';
import { SaveForm, TextField, str } from './form';
import { Pick } from './pick';

export function ReviewForm({ courseId }: { courseId: string }) {
  const t = useTranslations('learning');
  return (
    <Section title={t('reviewAccess')}>
      <SaveForm
        path="reviews/rate"
        label={t('rate')}
        payload={(f) => ({
          courseId,
          review: { rating: Number(str(f, 'rating')), body: str(f, 'body') },
        })}
      >
        <Pick
          name="rating"
          label={t('rating')}
          options={[5, 4, 3, 2, 1].map((n) => ({
            value: String(n),
            label: t('stars', { rating: n }),
          }))}
        />
        <TextField name="body" label={t('reviewText')} area maxLength={4000} />
      </SaveForm>
    </Section>
  );
}
