'use client';

import * as React from 'react';
import { Copy, ExternalLink, Eye, MoreHorizontal, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import {
  AdminShell,
  Badge,
  Breadcrumb,
  Button,
  Card,
  Checkbox,
  Cover,
  DataTable,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Field,
  FieldDescription,
  FieldError,
  FieldInline,
  FieldLabel,
  FileUpload,
  Form,
  FormActions,
  FormRow,
  FormSection,
  Input,
  LinkButton,
  PageBar,
  PageBody,
  Panel,
  Pagination,
  RadioCard,
  RadioGroup,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatTile,
  Switch,
  Tab,
  Tabs,
  TabsList,
  Textarea,
  UiLink,
  art,
  toast,
  type Column,
} from '@platform/ui';
import type { Locale } from '../lib/locales';
import { AccountMenu, href, useFrame } from '../lib/frame-data';
import { content, type CourseSummary } from '../content/school';

function Shell({ locale, current, children }: { locale: Locale; current: string; children: React.ReactNode }) {
  const { brand, adminGroups, adminTabs, c } = useFrame(locale);
  return (
    <AdminShell
      brand={brand}
      groups={adminGroups(current)}
      tabs={adminTabs(current)}
      account={<AccountMenu locale={locale} showName />}
      footer={
        <LinkButton variant="plain" size="icon-sm" href={href(locale, 'screens/home')} aria-label={c.admin.nav.site} title={c.admin.nav.site}>
          <ExternalLink aria-hidden />
        </LinkButton>
      }
    >
      {children}
    </AdminShell>
  );
}

export function NewCourseDialog({ locale, defaultOpen = false }: { locale: Locale; defaultOpen?: boolean }) {
  const d = content[locale].admin.newDialog;
  const label = content[locale].admin.newCourse;
  return (
    <Dialog defaultOpen={defaultOpen}>
      <DialogTrigger render={<Button variant="primary" art={art.launch} />}>
        <Plus aria-hidden />
        {label}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{d.title}</DialogTitle>
          <DialogDescription>{d.text}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Field>
            <FieldLabel>{d.name}</FieldLabel>
            <Input placeholder={d.namePlaceholder} autoFocus />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="primary" size="lg">
            {d.create}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AdminCoursesScreen({ locale }: { locale: Locale }) {
  const c = content[locale];
  const a = c.admin;
  const [tab, setTab] = React.useState<string>('all');
  const rows = c.courses.filter((course) => tab === 'all' || (tab === 'published' ? course.status === 'published' : course.status !== 'published'));
  const statusTone = { published: 'success', draft: 'neutral', scheduled: 'info' } as const;
  const columns: Column<CourseSummary>[] = [
    {
      key: 'course',
      header: a.columns.course,
      primary: true,
      cell: (course) => (
        <div className="flex items-center gap-3">
          <Cover art={art[course.art]} className="hidden w-16 shrink-0 rounded-sm @min-[40rem]:block" />
          <div className="flex min-w-0 flex-col">
            <UiLink href={href(locale, 'screens/admin-course-edit')} className="truncate rounded-xs font-medium text-fg outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
              {course.title}
            </UiLink>
            <span className="truncate text-sm font-normal text-fg-3">{course.level}</span>
          </div>
        </div>
      ),
    },
    { key: 'status', header: a.columns.status, cell: (course) => <Badge tone={statusTone[course.status]} dot>{a.status[course.status]}</Badge> },
    { key: 'students', header: a.columns.students, align: 'center', cell: (course) => <span className="num">{course.students.toLocaleString(locale)}</span> },
    { key: 'price', header: a.columns.price, align: 'center', cell: (course) => <span className="num">{course.price}</span> },
    { key: 'updated', header: a.columns.updated, hideWhenStacked: true, cell: (course) => course.updated },
    {
      key: 'actions',
      header: <span className="sr-only">{a.columns.actions}</span>,
      actions: true,
      cell: (course) => (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="plain" size="icon-sm" aria-label={`${a.columns.actions}: ${course.title}`} />}>
            <MoreHorizontal aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>
              <Pencil aria-hidden />
              {a.rowMenu.edit}
            </DropdownMenuItem>
            <DropdownMenuItem>
              <Eye aria-hidden />
              {a.rowMenu.preview}
            </DropdownMenuItem>
            <DropdownMenuItem>
              <Copy aria-hidden />
              {a.rowMenu.duplicate}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="danger">
              <Trash2 aria-hidden />
              {a.rowMenu.delete}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];
  return (
    <Shell locale={locale} current="courses">
      <PageBar title={a.coursesTitle} meta={a.coursesMeta} actions={<NewCourseDialog locale={locale} />} />
      <PageBody>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {a.stats.map((stat, i) => (
            <StatTile
              key={stat.label}
              art={art[stat.art]}
              label={stat.label}
              detail={stat.detail}
              value={stat.value}
              trend={{ label: stat.trend, direction: i === 2 ? 'flat' : 'up' }}
            />
          ))}
        </div>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs value={tab} onValueChange={(v) => setTab(String(v))}>
              <TabsList aria-label={a.coursesTitle}>
                <Tab value="all">
                  {a.tabs.all} <span className="num text-fg-3">{c.courses.length}</span>
                </Tab>
                <Tab value="published">
                  {a.tabs.published} <span className="num text-fg-3">{c.courses.filter((x) => x.status === 'published').length}</span>
                </Tab>
                <Tab value="drafts">
                  {a.tabs.drafts} <span className="num text-fg-3">{c.courses.filter((x) => x.status !== 'published').length}</span>
                </Tab>
              </TabsList>
            </Tabs>
            <div className="relative w-full sm:w-90">
              <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-fg-3" />
              <Input type="search" aria-label={a.search} placeholder={a.search} className="rounded-full ps-9" />
            </div>
          </div>
          <Card className="overflow-hidden">
            <DataTable caption={a.coursesTitle} columns={columns} rows={rows} rowKey={(row) => row.slug} />
          </Card>
          <Pagination page={1} count={3} hrefFor={(p) => href(locale, 'screens/admin-courses') + `?page=${p}`} />
        </div>
      </PageBody>
    </Shell>
  );
}

export function AdminCourseEditScreen({ locale }: { locale: Locale }) {
  const c = content[locale];
  const e = c.admin.edit;
  const course = c.courses[0]!;
  const [pricing, setPricing] = React.useState<string>('paid');
  const [files, setFiles] = React.useState<File[]>([]);
  const [uploadErrors, setUploadErrors] = React.useState<string[]>([]);
  return (
    <Shell locale={locale} current="courses">
      <PageBar
          title={e.title}
          meta={<Badge tone="success" dot>{c.admin.status.published}</Badge>}
          actions={
            <>
              <LinkButton variant="secondary" href={href(locale, 'screens/course')}>
                <Eye aria-hidden />
                {e.preview}
              </LinkButton>
              <Button variant="primary" onClick={() => toast.success(e.saved)}>
                {e.save}
              </Button>
            </>
          }
        />
      <PageBody>
        <Breadcrumb items={[{ label: e.crumbs[0], href: href(locale, 'screens/admin-courses') }, { label: e.crumbs[1] }]} />
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <Panel>
          <Form onSubmit={(ev) => ev.preventDefault()}>
            <FormSection title={e.basics} description={e.basicsText}>
              <Field>
                <FieldLabel>{e.name}</FieldLabel>
                <Input defaultValue={course.title} />
              </Field>
              <Field>
                <FieldLabel>{e.subtitle}</FieldLabel>
                <Input defaultValue={course.subtitle} />
              </Field>
              <Field>
                <FieldLabel>{e.description}</FieldLabel>
                <Textarea defaultValue={e.descriptionValue} />
              </Field>
              <Field>
                <FieldLabel>{e.level}</FieldLabel>
                <Select defaultValue={e.levels[0]} items={e.levels.map((level) => ({ label: level, value: level }))}>
                  <SelectTrigger className="sm:max-w-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {e.levels.map((level) => (
                      <SelectItem key={level} value={level}>
                        {level}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </FormSection>

            <FormSection title={e.pricing} description={e.pricingText}>
              <RadioGroup value={pricing} onValueChange={(v) => setPricing(String(v))} aria-label={e.pricing} className="grid gap-3 sm:grid-cols-2">
                <RadioCard value="free" title={e.free} description={e.freeText} />
                <RadioCard value="paid" title={e.paid} description={e.paidText} />
              </RadioGroup>
              {pricing === 'paid' ? (
                <FormRow>
                  <Field invalid>
                    <FieldLabel>{e.price}</FieldLabel>
                    <Input inputMode="decimal" defaultValue="0" className="num" />
                    <FieldError match>{e.priceError}</FieldError>
                  </Field>
                </FormRow>
              ) : null}
            </FormSection>

            <FormSection title={e.cover} description={e.coverText}>
              <Field invalid={uploadErrors.length > 0}>
                <FieldLabel>{e.cover}</FieldLabel>
                <FileUpload
                  accept={['image/png', 'image/jpeg']}
                  acceptLabel={e.coverTypes}
                  maxBytes={5 * 1024 * 1024}
                  files={files}
                  onFilesChange={setFiles}
                  onReject={setUploadErrors}
                  locale={locale}
                />
                {uploadErrors.map((message) => (
                  <FieldError key={message} match>
                    {message}
                  </FieldError>
                ))}
              </Field>
            </FormSection>

            <FormSection title={e.visibility} description={e.visibilityText}>
              <FieldInline className="items-center justify-between rounded-lg border border-line p-4">
                <div className="flex flex-col gap-0.5">
                  <FieldLabel>{e.listed}</FieldLabel>
                  <FieldDescription>{e.listedText}</FieldDescription>
                </div>
                <Switch defaultChecked />
              </FieldInline>
              <FieldInline>
                <Checkbox defaultChecked />
                <div className="flex flex-col gap-0.5">
                  <FieldLabel>{e.certificate}</FieldLabel>
                  <FieldDescription>{e.certificateText}</FieldDescription>
                </div>
              </FieldInline>
            </FormSection>

            <FormActions className="sm:justify-start">
              <Button variant="danger-ghost">
                <Trash2 aria-hidden />
                {e.deleteCourse}
              </Button>
            </FormActions>
          </Form>
          </Panel>

          <aside className="sticky top-6 hidden flex-col gap-3 xl:flex" aria-label={e.previewTitle}>
            <p className="text-sm font-medium text-fg-3">{e.previewTitle}</p>
            <Card className="overflow-hidden">
              <Cover art={art[course.art]} />
              <div className="flex flex-col gap-2 p-4">
                <Badge className="w-fit">{course.level}</Badge>
                <p className="text-md font-semibold text-fg">{course.title}</p>
                <p className="text-sm text-fg-2">{course.subtitle}</p>
                <p className="num pt-1 text-md font-semibold text-fg">{course.price}</p>
              </div>
            </Card>
          </aside>
        </div>
      </PageBody>
    </Shell>
  );
}
