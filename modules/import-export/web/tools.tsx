'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { BookOpen, Check, Download, FileJson, History, TriangleAlert, Upload, Users } from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Cover,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  EmptyState,
  Field,
  FieldInline,
  FieldLabel,
  FileUpload,
  IconButton,
  InfoTip,
  Input,
  LinkButton,
  Ltr,
  Panel,
  Switch,
  art,
  cn,
} from '@platform/ui';
import { api } from '../../../platform/http/client';
import { call, origin } from '../../../platform/http/browser';
import type { Locale } from '../../accounts';
import type { z } from 'zod';
import type { csvResult } from '../server/learners';
import { workbook, workbookToCsv } from './sheet';

const TEMPLATE_ROWS = [
  ['learner@example.test', ''],
  ['learner@example.test', 'pottery-basics'],
];

/** One numbered step of the import: its number (a tick once done), title and content. */
function Step({ n, done, title, info, children }: { n: number; done?: boolean; title: string; info?: string; children: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-4 gap-y-3">
      <span
        aria-hidden
        className={cn(
          'num grid size-8 place-items-center rounded-full text-sm font-semibold',
          done ? 'bg-success-soft text-success' : 'bg-surface-2 text-fg-2',
        )}
      >
        {done ? <Check className="size-4" /> : n}
      </span>
      <h3 className="flex min-h-8 items-center gap-1 text-base font-semibold text-fg">
        {title}
        {info ? <InfoTip about={title}>{info}</InfoTip> : null}
      </h3>
      <div className="col-start-2 flex min-w-0 flex-col gap-3">{children}</div>
    </li>
  );
}

export function ImportLearners({ locale }: { locale: Locale }) {
  const t = useTranslations('import-export');
  const [files, setFiles] = useState<File[]>([]);
  const [email, setEmail] = useState(false);
  const [result, setResult] = useState<z.infer<typeof csvResult>>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const checked = result && !result.problems.length;
  async function submit() {
    if (!files[0]) return;
    setBusy(true);
    setError('');
    try {
      const response = await call(
        api(origin()).api.admin['import-export'].learners.$post({
          json: {
            csv: /\.xlsx$/i.test(files[0].name) ? await workbookToCsv(files[0]) : await files[0].text(),
            locale,
            delivery: email ? 'email' : 'link',
            dryRun: !result || !!result.problems.length,
          },
        }),
      );
      if (response.ok) setResult(response.data);
      else setError(t('error'));
    } catch {
      setError(t('error'));
    } finally {
      setBusy(false);
    }
  }
  const template = 'data:text/csv;charset=utf-8,' + encodeURIComponent(['email,course', ...TEMPLATE_ROWS.map((r) => r.join(','))].join('\n') + '\n');
  return (
    <Panel
      art={art.people}
      title={t('learners')}
      info={t('learnersHint')}
      footer={
        <Button variant="primary" disabled={busy || !files.length || result?.applied} onClick={submit} className="max-sm:w-full">
          {checked ? <Upload aria-hidden /> : <Check aria-hidden />}
          {t(checked ? 'apply' : 'preview')}
        </Button>
      }
    >
      <ol className="flex flex-col gap-7">
        <Step n={1} done={files.length > 0} title={t('steps.template')}>
          <div role="region" tabIndex={0} aria-label={t('templatePreview')} className="overflow-x-auto rounded-md border border-line outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <table className="w-full text-xs sm:text-sm" dir="ltr">
              <caption className="sr-only">{t('templatePreview')}</caption>
              <thead className="bg-surface-2 text-fg-2">
                <tr>
                  <th scope="col" className="w-10 border-e border-line px-2 py-1.5 text-center font-medium text-fg-3 max-sm:hidden" />
                  <th scope="col" className="border-e border-line px-2 py-1.5 text-start font-semibold sm:px-3">
                    email
                  </th>
                  <th scope="col" className="px-2 py-1.5 text-start font-semibold sm:px-3">
                    course
                  </th>
                </tr>
              </thead>
              <tbody>
                {TEMPLATE_ROWS.map((r, i) => (
                  <tr key={i} className="border-t border-line">
                    <td className="num border-e border-line bg-surface-2 px-2 py-1.5 text-center text-fg-3 max-sm:hidden">{i + 2}</td>
                    <td className="border-e border-line px-2 py-1.5 whitespace-nowrap text-fg sm:px-3">{r[0]}</td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-fg sm:px-3">{r[1]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                const url = URL.createObjectURL(workbook([['email', 'course'], ...TEMPLATE_ROWS]));
                const link = Object.assign(document.createElement('a'), { href: url, download: 'learners.xlsx' });
                link.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              }}
            >
              <Download aria-hidden />
              {t('templateExcel')}
            </Button>
            <LinkButton variant="secondary" size="sm" href={template} download="learners.csv">
              <Download aria-hidden />
              {t('template')}
            </LinkButton>
          </div>
        </Step>
        <Step n={2} done={Boolean(checked)} title={t('steps.upload')}>
          <FileUpload
            accept={['.csv', '.xlsx']}
            acceptLabel={t('fileTypes')}
            maxBytes={512000}
            locale={locale}
            files={files}
            disabled={busy}
            onFilesChange={(v) => {
              setFiles(v);
              setResult(undefined);
              setError('');
            }}
            onReject={(v) => setError(v.join(' '))}
          />
        </Step>
        <Step n={3} done={Boolean(result?.applied)} title={t('steps.check')}>
          <FieldInline className="items-center justify-between gap-4 rounded-lg bg-surface-2 px-4 py-3">
            <span className="flex items-center gap-1">
              <FieldLabel className="font-medium">{t('email')}</FieldLabel>
              <InfoTip about={t('email')}>{t('emailInfo')}</InfoTip>
            </span>
            <Switch
              checked={email}
              disabled={busy}
              onCheckedChange={(v) => {
                setEmail(v);
                setResult(undefined);
              }}
            />
          </FieldInline>
          {result ? (
            result.problems.length ? (
              <div role="alert" className="flex flex-col overflow-clip rounded-md border border-line">
                <p className="flex items-center gap-2 bg-danger-soft px-4 py-2.5 text-sm font-semibold text-danger">
                  <TriangleAlert aria-hidden className="size-4" />
                  {t('problems', { count: result.problems.length })}
                </p>
                <ul className="flex flex-col divide-y divide-line">
                  {result.problems.map((p, i) => (
                    <li key={i} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                      <Badge tone="neutral" className="num">
                        {t('row', { row: p.row })}
                      </Badge>
                      <span className="text-fg">{t('issue.' + p.code)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <Alert tone="success" title={t(result.applied ? 'done' : 'ready', { count: result.count })} />
            )
          ) : null}
          {result?.links.length ? (
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium text-fg">{t('links')}</span>
              <ul className="flex flex-col gap-2">
                {result.links.map((l) => (
                  <li key={l.email} className="grid gap-1.5 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] sm:items-center sm:gap-3">
                    <Ltr className="truncate text-sm text-fg-2">{l.email}</Ltr>
                    <Input readOnly aria-label={l.email} value={l.url} dir="ltr" className="num" onFocus={(e) => e.currentTarget.select()} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {error && <Alert tone="danger" title={error} />}
        </Step>
      </ol>
    </Panel>
  );
}

type ShelfCourse = { id: string; title: string; slug: string; status: 'draft' | 'published' | 'archived'; cover?: string; lessons: number };
const statusTone = { draft: 'neutral', published: 'success', archived: 'warning' } as const;

/** The school's courses, each ready to download as a file, and the way to bring one in. */
export function CourseShelf({ locale, courses }: { locale: Locale; courses: ShelfCourse[] }) {
  const t = useTranslations('import-export');
  // A phone shows the first few courses, then one button for the rest.
  const [all, setAll] = useState(false);
  return (
    <Panel flush icon={<FileJson />} title={t('courses')} count={courses.length} info={t('exportInfo')} action={<ImportCourse locale={locale} />}>
      {courses.length ? (
        <ul className="flex flex-col divide-y divide-line">
          {courses.map((course) => (
            <li key={course.id} className={cn('flex items-center gap-3 px-5 py-3', !all && 'max-sm:nth-[n+4]:hidden')}>
              <Cover src={course.cover} title={course.title} ratio="square" className="size-12 shrink-0 rounded-md" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span dir="auto" className="truncate font-medium text-fg">{course.title}</span>
                <span className="flex items-center gap-2 text-sm text-fg-3">
                  <Badge tone={statusTone[course.status]}>{t('status.' + course.status)}</Badge>
                  <span className="truncate">{t('lessons', { count: course.lessons })}</span>
                </span>
              </span>
              <IconButton
                label={t('downloadCourse', { title: course.title })}
                render={<a download href={'/api/admin/import-export/courses/' + course.id} />}
                nativeButton={false}
              >
                <Download aria-hidden />
              </IconButton>
            </li>
          ))}
          {courses.length > 3 && !all ? (
            <li className="px-5 py-3 sm:hidden">
              <Button variant="secondary" className="w-full" onClick={() => setAll(true)}>
                {t('allCourses', { count: courses.length })}
              </Button>
            </li>
          ) : null}
        </ul>
      ) : (
        <EmptyState art={art.book} title={t('emptyCoursesTitle')} description={t('emptyCourses')} />
      )}
    </Panel>
  );
}

export function ImportCourse({ locale }: { locale: Locale }) {
  const t = useTranslations('import-export');
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [slug, setSlug] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit() {
    if (!files[0]) return;
    setBusy(true);
    setError('');
    try {
      const archive = JSON.parse(await files[0].text());
      const response = await call(api(origin()).api.admin['import-export'].courses.$post({ json: { slug, archive } }));
      if (response.ok) router.push('/' + locale + '/admin/courses/' + response.data.id);
      else setError(t(response.code === 'slug_taken' ? 'taken' : 'error'));
    } catch {
      setError(t('error'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="secondary" size="sm" aria-label={t('course')} />}>
        <Upload aria-hidden />
        {/* On a phone the button keeps to its icon, so it stays on the title's line. */}
        <span aria-hidden className="max-sm:hidden">
          {t('course')}
        </span>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('course')}</DialogTitle>
          <DialogDescription>{t('courseText')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-5">
          <Field>
            <span className="flex items-center gap-1">
              <FieldLabel>{t('slug')}</FieldLabel>
              <InfoTip about={t('slug')}>{t('slugInfo')}</InfoTip>
            </span>
            <Input value={slug} dir="ltr" className="text-start rtl:text-end" placeholder="pottery-basics" onChange={(e) => setSlug(e.target.value)} />
          </Field>
          <FileUpload
            accept={['.json']}
            acceptLabel="JSON"
            maxBytes={64 * 1024 * 1024}
            files={files}
            locale={locale}
            onFilesChange={setFiles}
            onReject={(v) => setError(v.join(' '))}
            disabled={busy}
          />
          {error && <Alert tone="danger" title={error} />}
        </DialogBody>
        <DialogFooter>
          <Button variant="primary" size="lg" disabled={busy || !files.length || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)} onClick={submit}>
            {t('import')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** What was imported lately, newest first. */
export function ImportHistory({
  locale,
  items,
}: {
  locale: Locale;
  items: { id: string; kind: 'learners' | 'course'; count: number; course: string | null; who: string | null; at: string }[];
}) {
  const t = useTranslations('import-export');
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
  return (
    <Panel flush icon={<History />} title={t('history')}>
      {items.length ? (
        <ol className="flex flex-col divide-y divide-line">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-3 px-5 py-3">
              <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-2 text-fg-2 [&_svg]:size-4">
                {item.kind === 'course' ? <BookOpen /> : <Users />}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span dir="auto" className="truncate text-base text-fg">
                  {item.kind === 'course' ? (item.course ?? t('removedCourse')) : t('importedLearners', { count: item.count })}
                </span>
                <span className="truncate text-sm text-fg-3">
                  {item.who ?? t('someone')} · <span className="num">{date.format(new Date(item.at))}</span>
                </span>
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="px-5 py-6 text-center text-sm text-fg-3">{t('historyEmpty')}</p>
      )}
    </Panel>
  );
}
