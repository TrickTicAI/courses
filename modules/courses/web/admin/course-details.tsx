'use client';

import { direction } from '../../../../platform/i18n/locales';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Archive, FileText, Image as ImageIcon, Trash2, Undo2 } from 'lucide-react';
import {
  Badge,
  Button,
  Cover,
  Field,
  FieldError,
  FieldGrid,
  FieldLabel,
  FileUpload,
  InfoTip,
  Input,
  Panel,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tab,
  Tabs,
  TabsList,
  Textarea,
  toast,
} from '@platform/ui';
import type { Locale } from '../../server/content';
import { IMAGE_TYPES, MAX_UPLOAD, fileToBase64, uploadMedia, useErrorText } from '../lib/client';
import { LOCALES, type Tree } from './curriculum-store';
import { DeleteCourseDialog, SLUG } from './courses-client';
import { Watermark } from './watermark';

/** The course's own settings (the Details tab), loaded when the tab opens. */
export function Details({
  locale,
  tree,
  commit,
}: {
  locale: Locale;
  tree: Tree;
  commit: (change: (tree: Tree) => Tree) => Promise<boolean>;
}) {
  const t = useTranslations('courses.admin');
  const errorText = useErrorText();
  const router = useRouter();
  const [lang, setLang] = React.useState<Locale>(tree.defaultLocale);
  const [draft, setDraft] = React.useState(() => ({
    translations: tree.translations,
    slug: tree.slug,
    defaultLocale: tree.defaultLocale,
  }));
  const [files, setFiles] = React.useState<File[]>([]);
  const [uploadErrors, setUploadErrors] = React.useState<string[]>([]);
  const [uploading, setUploading] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const dirty =
    JSON.stringify(draft.translations) !== JSON.stringify(tree.translations) ||
    draft.slug !== tree.slug ||
    draft.defaultLocale !== tree.defaultLocale;
  const copy = draft.translations[lang] ?? {};
  const base = draft.translations[draft.defaultLocale] ?? {};
  const isDefault = lang === draft.defaultLocale;
  const slugOk = SLUG.test(draft.slug);
  const setCopy = (field: 'title' | 'description', value: string) =>
    setDraft((d) => ({ ...d, translations: { ...d.translations, [lang]: { ...d.translations[lang], [field]: value } } }));

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!slugOk) return;
    // An emptied field in the other language goes back to inheriting the default.
    const translations = Object.fromEntries(
      LOCALES.flatMap((l) => {
        const c = draft.translations[l];
        if (!c) return [];
        if (l === draft.defaultLocale) return [[l, { title: c.title?.trim() ?? '', description: c.description ?? '' }]];
        const entry = { ...(c.title?.trim() ? { title: c.title.trim() } : {}), ...(c.description?.trim() ? { description: c.description } : {}) };
        return Object.keys(entry).length ? [[l, entry]] : [];
      }),
    );
    if (await commit((tr) => ({ ...tr, translations, slug: draft.slug, defaultLocale: draft.defaultLocale })))
      toast.success(t('editor.detailsSaved'));
  }

  async function upload(chosen: File[]) {
    setFiles(chosen);
    const file = chosen[0];
    if (!file) return;
    setUploading(true);
    try {
      const media = await uploadMedia(tree.id, file, await fileToBase64(file));
      if (await commit((tr) => ({ ...tr, coverId: media.id }))) toast.success(t('editor.coverUploaded'));
      setFiles([]);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <form onSubmit={save}>
        <Panel
          icon={<FileText />}
          title={t('editor.basics')}
          info={t('editor.basicsText')}
          footer={
            <>
              {dirty ? <span className="me-auto text-sm text-warning">{t('editor.unsaved')}</span> : null}
              <Button type="submit" variant="primary" disabled={!dirty || !slugOk}>
                {t('editor.saveDetails')}
              </Button>
            </>
          }
        >
          <Tabs value={lang} onValueChange={(v) => setLang(v as Locale)}>
            <TabsList aria-label={t('language')}>
              {LOCALES.map((l) => (
                <Tab key={l} value={l}>
                  {t(`languages.${l}`)}
                  {l === draft.defaultLocale ? <Badge tone="brand">{t('defaultBadge')}</Badge> : null}
                </Tab>
              ))}
            </TabsList>
          </Tabs>
          {!isDefault && !copy.title && !copy.description ? (
            <p className="-mt-2 text-sm text-fg-3">
              {t('inherits', { language: t(`languages.${draft.defaultLocale}`), target: t(`languages.${lang}`) })}
            </p>
          ) : null}
          <FieldGrid>
            <Field className="sm:col-span-2">
              <FieldLabel>{t('editor.titleLabel')}</FieldLabel>
              <Input
                value={copy.title ?? ''}
                placeholder={isDefault ? undefined : base.title}
                onChange={(e) => setCopy('title', e.target.value)}
                required={isDefault}
                maxLength={200}
                dir={direction(lang)}
                lang={lang}
              />
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel className="flex items-center gap-1">
                {t('editor.description')}
                <InfoTip about={t('editor.description')}>{t('editor.descriptionHint')}</InfoTip>
              </FieldLabel>
              <Textarea
                rows={4}
                value={copy.description ?? ''}
                placeholder={isDefault ? undefined : base.description}
                onChange={(e) => setCopy('description', e.target.value)}
                maxLength={8000}
                dir={direction(lang)}
                lang={lang}
              />
            </Field>
            <Field invalid={!slugOk}>
              <FieldLabel className="flex items-center gap-1">
                {t('editor.slug')}
                <InfoTip about={t('editor.slug')}>
                  {t('editor.addressText')} {t('create.slugHint')}
                </InfoTip>
              </FieldLabel>
              <div className="flex items-center gap-2" dir="ltr">
                <span className="shrink-0 text-sm text-fg-3">/courses/</span>
                <Input value={draft.slug} onChange={(e) => setDraft((d) => ({ ...d, slug: e.target.value.toLowerCase() }))} maxLength={120} dir="ltr" required />
              </div>
              {!slugOk ? <FieldError match>{t('create.slugHint')}</FieldError> : null}
            </Field>
            <Field>
              <FieldLabel className="flex items-center gap-1">
                {t('editor.defaultLanguage')}
                <InfoTip about={t('editor.defaultLanguage')}>{t('create.languageHint')}</InfoTip>
              </FieldLabel>
              <Select
                items={LOCALES.map((l) => ({ value: l, label: t(`languages.${l}`) }))}
                value={draft.defaultLocale}
                onValueChange={(v) => setDraft((d) => ({ ...d, defaultLocale: v as Locale }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LOCALES.map((l) => (
                    <SelectItem key={l} value={l}>
                      {t(`languages.${l}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <div className="border-t border-line pt-4 sm:col-span-2">
              <Watermark courseId={tree.id} />
            </div>
          </FieldGrid>
        </Panel>
      </form>

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Panel icon={<ImageIcon />} title={t('editor.cover')} info={t('editor.coverText')}>
          {tree.coverId ? (
            <div className="flex flex-col items-start gap-3">
              <Cover src={`/api/courses/media/${tree.coverId}`} className="w-full rounded-lg" />
              <Button variant="ghost" size="sm" onClick={() => commit((tr) => ({ ...tr, coverId: null }))}>
                {t('editor.removeCover')}
              </Button>
            </div>
          ) : null}
          <Field invalid={uploadErrors.length > 0}>
            <FieldLabel className="sr-only">{t('editor.cover')}</FieldLabel>
            <FileUpload
              accept={IMAGE_TYPES}
              acceptLabel={t('editor.coverTypes')}
              maxBytes={MAX_UPLOAD}
              files={files}
              onFilesChange={upload}
              onReject={setUploadErrors}
              disabled={uploading}
              locale={locale}
            />
            {uploadErrors.map((m) => (
              <FieldError key={m} match>
                {m}
              </FieldError>
            ))}
          </Field>
        </Panel>

        <Panel icon={<Archive />} title={t('editor.danger')}>
          <p className="text-base text-fg-2">{t('editor.dangerText')}</p>
          <div className="flex flex-wrap gap-2">
            {tree.status === 'archived' ? (
              <Button
                variant="secondary"
                onClick={async () => {
                  if (await commit((tr) => ({ ...tr, status: 'draft' }))) toast.success(t('editor.unpublished'));
                }}
              >
                <Undo2 aria-hidden />
                {t('editor.restore')}
              </Button>
            ) : (
              <Button
                variant="secondary"
                onClick={async () => {
                  if (await commit((tr) => ({ ...tr, status: 'archived' }))) toast.success(t('editor.archived'));
                }}
              >
                <Archive aria-hidden />
                {t('editor.archive')}
              </Button>
            )}
            <Button variant="danger-ghost" onClick={() => setDeleting(true)}>
              <Trash2 aria-hidden />
              {t('editor.deleteCourse')}
            </Button>
          </div>
        </Panel>
      </div>
      {deleting ? (
        <DeleteCourseDialog
          course={{ id: tree.id, title: base.title ?? tree.slug, revision: tree.revision }}
          open
          onOpenChange={setDeleting}
          onDeleted={() => router.push(`/${locale}/admin/courses`)}
        />
      ) : null}
    </div>
  );
}
