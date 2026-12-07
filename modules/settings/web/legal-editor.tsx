'use client';

import { direction } from '../../../platform/i18n/locales';
import { useId, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Bold, Check, ExternalLink, Heading2, Italic, Link2, List, Unlink } from 'lucide-react';
import {
  Badge,
  Button,
  Field,
  FieldLabel,
  Form,
  IconButton,
  Input,
  LinkButton,
  PageColumns,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Panel,
  Prose,
  Tab,
  Tabs,
  TabsList,
  TabsPanel,
  art,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  cn,
  fieldControl,
} from '@platform/ui';
import { fromEditor, toEditor, type LegalDocument } from '../document';
import { SettingsFailure, useSave, type Locale } from './shared';

type Page = 'terms' | 'privacy' | 'accessibility';
export type Legal = Record<Page, Record<string, LegalDocument>>;
const PAGES: Page[] = ['terms', 'privacy', 'accessibility'];
const written = (doc: LegalDocument | undefined) => Boolean(doc?.some((block) => block.spans.some((span) => span.text.trim())));

export function LegalSection({ initial, languages }: { initial: Legal; languages: Locale[] }) {
  const t = useTranslations('settings.legal');
  const tl = useTranslations('accounts.languages');
  const [page, setPage] = useState<Page>('terms');
  const [language, setLanguage] = useState<Locale>(languages[0] ?? 'en');
  const [pending, setPending] = useState(false);
  const formId = useId();
  const languageSelect = (
    <Field className="ms-auto flex-row items-center gap-2">
      <FieldLabel className="font-normal text-fg-2">{t('language')}</FieldLabel>
      <Select value={language} onValueChange={(v) => setLanguage(v as Locale)} items={languages.map((l) => ({ value: l, label: tl(l) }))}>
        <SelectTrigger className="w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {languages.map((l) => (
            <SelectItem key={l} value={l}>
              {tl(l)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
  return (
    <PageColumns
      asideLabel={t('status')}
      aside={
        <Panel title={t('status')} level={2}>
          <ul className="-my-2 flex flex-col divide-y divide-line">
            {PAGES.map((p) => (
              <li key={p} className="flex flex-col gap-2 py-3">
                <button
                  type="button"
                  onClick={() => setPage(p)}
                  aria-pressed={p === page}
                  className="self-start rounded-xs text-start text-base font-medium text-fg outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring aria-pressed:font-semibold"
                >
                  {t('pages.' + p)}
                </button>
                <div className="flex flex-wrap gap-1.5">
                  {languages.map((l) => (
                    <Badge key={l} tone={written(initial[p][l]) ? 'success' : 'neutral'}>
                      {written(initial[p][l]) ? <Check aria-hidden /> : null}
                      {tl(l)}
                      <span className="sr-only">{t(written(initial[p][l]) ? 'written' : 'notWritten')}</span>
                    </Badge>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          <p className="text-sm text-fg-3">{t('statusText')}</p>
        </Panel>
      }
    >
      <Tabs value={page} onValueChange={(v) => setPage(v as Page)}>
        <Panel
          art={art.legal}
          title={t('title')}
          info={t('text')}
          footer={
            <>
              <LinkButton variant="ghost" href={`/${language}/${page}`} target="_blank" className="me-auto">
                <ExternalLink aria-hidden />
                {t('view')}
              </LinkButton>
              <Button variant="primary" type="submit" form={formId} disabled={pending}>
                {t('save')}
              </Button>
            </>
          }
          toolbar={
            <>
              <TabsList aria-label={t('page')}>
                {PAGES.map((p) => (
                  <Tab key={p} value={p}>
                    {t('pages.' + p)}
                  </Tab>
                ))}
              </TabsList>
              {languageSelect}
            </>
          }
        >
          {PAGES.map((p) => (
            <TabsPanel key={p} value={p}>
              {p === page ? (
                <LegalDocumentEditor key={p + language} id={formId} onPending={setPending} page={p} language={language} initial={initial[p][language] ?? []} />
              ) : null}
            </TabsPanel>
          ))}
        </Panel>
      </Tabs>
    </PageColumns>
  );
}

function LegalDocumentEditor({
  id,
  page,
  language,
  initial,
  onPending,
}: {
  id: string;
  page: Page;
  language: Locale;
  initial: LegalDocument;
  onPending: (pending: boolean) => void;
}) {
  const t = useTranslations('settings.legal');
  const { save, failure } = useSave({});
  const [href, setHref] = useState('');
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2] },
        blockquote: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        orderedList: false,
        strike: false,
        underline: false,
        link: { openOnClick: false, autolink: true, protocols: ['http', 'https'], defaultProtocol: 'https' },
      }),
    ],
    content: toEditor(initial),
    editorProps: {
      attributes: {
        dir: direction(language),
        lang: language,
        'aria-label': t('editor', { page: t('pages.' + page) }),
        'aria-multiline': 'true',
        role: 'textbox',
        class: 'min-h-64 outline-none',
      },
    },
  });
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      heading: e?.isActive('heading') ?? false,
      bold: e?.isActive('bold') ?? false,
      italic: e?.isActive('italic') ?? false,
      bullet: e?.isActive('bulletList') ?? false,
      link: e?.isActive('link') ?? false,
    }),
  });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    onPending(true);
    await save({ section: 'legal', page, locale: language, value: fromEditor(editor.getJSON()) });
    onPending(false);
  }
  const chain = () => editor!.chain().focus();
  return (
    <Form method="post" id={id} onSubmit={submit} className="gap-4">
      <div role="toolbar" aria-label={t('toolbar')} className="flex flex-wrap items-center gap-1">
        <IconButton type="button" label={t('heading')} aria-pressed={state?.heading} onClick={() => chain().toggleHeading({ level: 2 }).run()}>
          <Heading2 aria-hidden />
        </IconButton>
        <IconButton type="button" label={t('bold')} aria-pressed={state?.bold} onClick={() => chain().toggleBold().run()}>
          <Bold aria-hidden />
        </IconButton>
        <IconButton type="button" label={t('italic')} aria-pressed={state?.italic} onClick={() => chain().toggleItalic().run()}>
          <Italic aria-hidden />
        </IconButton>
        <IconButton type="button" label={t('bullets')} aria-pressed={state?.bullet} onClick={() => chain().toggleBulletList().run()}>
          <List aria-hidden />
        </IconButton>
        {state?.link ? (
          <IconButton type="button" label={t('unlink')} onClick={() => chain().unsetLink().run()}>
            <Unlink aria-hidden />
          </IconButton>
        ) : (
          <Popover>
            <PopoverTrigger render={<Button variant="plain" size="icon-sm" type="button" aria-label={t('link')} />}>
              <Link2 aria-hidden />
            </PopoverTrigger>
            <PopoverContent className="flex w-80 flex-col gap-3">
              <Field>
                <FieldLabel>{t('linkAddress')}</FieldLabel>
                <Input type="url" dir="ltr" className="text-start" placeholder="https://" value={href} onChange={(e) => setHref(e.target.value)} />
              </Field>
              <Button
                variant="primary"
                type="button"
                disabled={!/^https?:\/\/\S+$/i.test(href)}
                onClick={() => {
                  chain().extendMarkRange('link').setLink({ href }).run();
                  setHref('');
                }}
              >
                {t('addLink')}
              </Button>
            </PopoverContent>
          </Popover>
        )}
      </div>
      <Prose className={cn(fieldControl, 'min-h-72 max-w-none px-4 py-3')}>
        <EditorContent editor={editor} />
      </Prose>
      <SettingsFailure failure={failure} />
    </Form>
  );
}
