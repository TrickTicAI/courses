'use client';

import * as React from 'react';
import { ArrowRight, Bold, Copy, Italic, Link2, MoreHorizontal, Pencil, Plus, Share2, Trash2, Underline } from 'lucide-react';
import {
  Accordion,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
  Alert,
  Avatar,
  Badge,
  Breadcrumb,
  Button,
  ButtonGroup,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  Checkbox,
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
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  EmptyState,
  Field,
  FieldDescription,
  FieldError,
  FieldInline,
  FieldLabel,
  Fieldset,
  FieldsetLegend,
  FileUpload,
  Form,
  FormActions,
  FormRow,
  FormSection,
  IconButton,
  Input,
  LinkButton,
  Ltr,
  PageHeader,
  Pagination,
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
  Progress,
  ProgressRing,
  Prose,
  Radio,
  RadioCard,
  RadioGroup,
  Section,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetTrigger,
  Skeleton,
  Spinner,
  StatTile,
  Switch,
  Tab,
  Tabs,
  TabsList,
  TabsPanel,
  Textarea,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  VideoFrame,
  art,
  deriveBrand,
  contrastRatio,
  toast,
  type Column,
} from '@platform/ui';
import type { Locale } from '../lib/locales';
import { content } from '../content/school';
import { Surfaces } from './surfaces';

import type { Group } from '../lib/routes';
export type { Group };

const L = (locale: Locale, en: string, he: string) => (locale === 'he' ? he : en);

function Demo({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <Section title={title} level={3} className="border-t border-line pt-6 first:border-t-0 first:pt-0">
      <div className={className ?? 'flex flex-wrap items-center gap-3'}>{children}</div>
    </Section>
  );
}

function Actions({ locale }: { locale: Locale }) {
  return (
    <>
      <Demo title={L(locale, 'Button looks', 'סוגי כפתורים')}>
        <Button variant="primary" art={art.launch}>
          {L(locale, 'Publish course', 'פרסום הקורס')}
        </Button>
        <Button variant="secondary">{L(locale, 'Preview', 'תצוגה מקדימה')}</Button>
        <Button variant="ghost">{L(locale, 'Duplicate', 'שכפול')}</Button>
        <Button variant="plain">{L(locale, 'Skip', 'דילוג')}</Button>
        <Button variant="danger">{L(locale, 'Delete', 'מחיקה')}</Button>
        <Button variant="danger-ghost">
          <Trash2 aria-hidden />
          {L(locale, 'Remove', 'הסרה')}
        </Button>
        <Button variant="link">{L(locale, 'Read the terms', 'לתנאי השימוש')}</Button>
      </Demo>
      <Demo title={L(locale, 'Sizes and states', 'גדלים ומצבים')}>
        <Button variant="primary" size="sm">
          {L(locale, 'Small', 'קטן')}
        </Button>
        <Button variant="primary">{L(locale, 'Medium', 'בינוני')}</Button>
        <Button variant="primary" size="lg">
          {L(locale, 'Large', 'גדול')}
        </Button>
        <Button variant="primary" disabled>
          {L(locale, 'Disabled', 'לא זמין')}
        </Button>
        <Button variant="secondary" disabled focusableWhenDisabled>
          <Spinner />
          {L(locale, 'Saving', 'שומר')}
        </Button>
      </Demo>
      <Demo title={L(locale, 'Link button', 'קישור בצורת כפתור')}>
        <LinkButton variant="primary" href="#course">
          {L(locale, 'Go to the course', 'לקורס')}
          <ArrowRight aria-hidden className="icon-dir" />
        </LinkButton>
        <LinkButton variant="secondary" href="#lessons">
          {L(locale, 'All lessons', 'לכל השיעורים')}
        </LinkButton>
      </Demo>
      <Demo title={L(locale, 'Icon buttons and groups', 'כפתורי סמל וקבוצות')}>
        <IconButton label={L(locale, 'Share', 'שיתוף')}>
          <Share2 aria-hidden />
        </IconButton>
        <IconButton label={L(locale, 'Copy link', 'העתקת קישור')}>
          <Link2 aria-hidden />
        </IconButton>
        <ButtonGroup aria-label={L(locale, 'Text style', 'סגנון טקסט')}>
          <Button size="icon" aria-label={L(locale, 'Bold', 'מודגש')}>
            <Bold aria-hidden />
          </Button>
          <Button size="icon" aria-label={L(locale, 'Italic', 'נטוי')}>
            <Italic aria-hidden />
          </Button>
          <Button size="icon" aria-label={L(locale, 'Underline', 'קו תחתון')}>
            <Underline aria-hidden />
          </Button>
        </ButtonGroup>
      </Demo>
      <Demo title={L(locale, 'On the brand colour', 'על צבע המותג')}>
        <div className="flex w-full flex-wrap items-center gap-3 rounded-xl bg-brand p-6 text-on-brand">
          <span className="text-md font-medium">{L(locale, 'Free first lesson', 'שיעור ראשון חינם')}</span>
          <Button variant="inverse">{L(locale, 'Start now', 'להתחיל עכשיו')}</Button>
        </div>
      </Demo>
    </>
  );
}

function Forms({ locale }: { locale: Locale }) {
  const [files, setFiles] = React.useState<File[]>([]);
  const [errors, setErrors] = React.useState<string[]>([]);
  const levels = [L(locale, 'Beginner', 'מתחילים'), L(locale, 'Intermediate', 'מתקדמים'), L(locale, 'All levels', 'כל הרמות')];
  return (
    <>
      <Demo title={L(locale, 'Text fields', 'שדות טקסט')} className="grid gap-5 sm:grid-cols-2">
        <Field>
          <FieldLabel>{L(locale, 'Full name', 'שם מלא')}</FieldLabel>
          <Input placeholder={L(locale, 'Dana Levi', 'דנה לוי')} />
        </Field>
        <Field>
          <FieldLabel optional={L(locale, 'optional', 'לא חובה')}>{L(locale, 'Phone', 'טלפון')}</FieldLabel>
          <Input type="tel" dir="ltr" placeholder="050-123-4567" className="rtl:text-end" />
          <FieldDescription>{L(locale, 'Only for course reminders.', 'רק לתזכורות על הקורס.')}</FieldDescription>
        </Field>
        <Field invalid>
          <FieldLabel>{L(locale, 'E-mail', 'מייל')}</FieldLabel>
          <Input type="email" dir="ltr" defaultValue="dana@" className="rtl:text-end" />
          <FieldError match>{L(locale, 'Enter a full e-mail address', 'צריך כתובת מייל מלאה')}</FieldError>
        </Field>
        <Field disabled>
          <FieldLabel>{L(locale, 'School address', 'כתובת בית הספר')}</FieldLabel>
          <Input dir="ltr" defaultValue="courses.maya.example" className="rtl:text-end" />
        </Field>
        <Field className="sm:col-span-2">
          <FieldLabel>{L(locale, 'About the course', 'על הקורס')}</FieldLabel>
          <Textarea defaultValue={content[locale].admin.edit.descriptionValue} />
        </Field>
      </Demo>
      <Demo title={L(locale, 'Select', 'בחירה מרשימה')} className="grid gap-5 sm:grid-cols-2">
        <Field>
          <FieldLabel>{L(locale, 'Level', 'רמה')}</FieldLabel>
          <Select defaultValue={levels[0]} items={levels.map((value) => ({ label: value, value }))}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {levels.map((level) => (
                <SelectItem key={level} value={level}>
                  {level}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </Demo>
      <Demo title={L(locale, 'Checkbox, radio and switch', 'תיבת סימון, בחירה ומתג')} className="grid gap-6 sm:grid-cols-3">
        <Fieldset>
          <FieldsetLegend>{L(locale, 'Send me', 'לשלוח לי')}</FieldsetLegend>
          <FieldInline>
            <Checkbox defaultChecked />
            <FieldLabel>{L(locale, 'New lessons', 'שיעורים חדשים')}</FieldLabel>
          </FieldInline>
          <FieldInline>
            <Checkbox />
            <FieldLabel>{L(locale, 'Offers', 'מבצעים')}</FieldLabel>
          </FieldInline>
          <FieldInline disabled>
            <Checkbox indeterminate />
            <FieldLabel>{L(locale, 'Receipts (always on)', 'קבלות (תמיד)')}</FieldLabel>
          </FieldInline>
        </Fieldset>
        <Fieldset render={<RadioGroup defaultValue="week" />}>
          <FieldsetLegend>{L(locale, 'Reminder', 'תזכורת')}</FieldsetLegend>
          {[
            ['day', L(locale, 'Every day', 'כל יום')],
            ['week', L(locale, 'Once a week', 'פעם בשבוע')],
            ['never', L(locale, 'Never', 'אף פעם')],
          ].map(([value, label]) => (
            <FieldInline key={value}>
              <Radio value={value} />
              <FieldLabel>{label}</FieldLabel>
            </FieldInline>
          ))}
        </Fieldset>
        <Fieldset>
          <FieldsetLegend>{L(locale, 'Course page', 'דף הקורס')}</FieldsetLegend>
          <FieldInline className="items-center">
            <Switch defaultChecked />
            <FieldLabel>{L(locale, 'Show reviews', 'להציג ביקורות')}</FieldLabel>
          </FieldInline>
          <FieldInline className="items-center">
            <Switch />
            <FieldLabel>{L(locale, 'Show the price', 'להציג את המחיר')}</FieldLabel>
          </FieldInline>
        </Fieldset>
      </Demo>
      <Demo title={L(locale, 'Choice cards', 'כרטיסי בחירה')} className="w-full">
        <RadioGroup defaultValue="paid" aria-label={L(locale, 'Price', 'מחיר')} className="grid w-full gap-3 sm:grid-cols-2">
          <RadioCard value="free" title={L(locale, 'Free', 'חינם')} description={L(locale, 'Anyone who signs up can take it.', 'כל מי שנרשם יכול ללמוד.')} />
          <RadioCard value="paid" title={L(locale, 'Paid', 'בתשלום')} description={L(locale, 'One payment, lifetime access.', 'תשלום אחד, גישה לתמיד.')} />
        </RadioGroup>
      </Demo>
      <Demo title={L(locale, 'File upload', 'העלאת קובץ')} className="w-full max-w-xl">
        <Field invalid={errors.length > 0} className="w-full">
          <FieldLabel>{L(locale, 'Cover picture', 'תמונת שער')}</FieldLabel>
          <FileUpload accept={['image/png', 'image/jpeg']} acceptLabel={L(locale, 'PNG or JPG', 'PNG או JPG')} maxBytes={5 * 1024 * 1024} files={files} onFilesChange={setFiles} onReject={setErrors} locale={locale} />
          {errors.map((m) => (
            <FieldError key={m} match>
              {m}
            </FieldError>
          ))}
        </Field>
      </Demo>
      <Demo title={L(locale, 'Form layout', 'מבנה טופס')} className="w-full">
        <Card className="w-full p-6">
          <Form onSubmit={(e) => e.preventDefault()}>
            <FormSection title={L(locale, 'Your details', 'הפרטים שלך')} description={L(locale, 'Shown on your certificate.', 'יופיעו על התעודה.')}>
              <FormRow>
                <Field>
                  <FieldLabel>{L(locale, 'First name', 'שם פרטי')}</FieldLabel>
                  <Input defaultValue={L(locale, 'Dana', 'דנה')} />
                </Field>
                <Field>
                  <FieldLabel>{L(locale, 'Last name', 'שם משפחה')}</FieldLabel>
                  <Input defaultValue={L(locale, 'Levi', 'לוי')} />
                </Field>
              </FormRow>
            </FormSection>
            <FormActions>
              <Button variant="ghost">{L(locale, 'Discard changes', 'ביטול השינויים')}</Button>
              <Button variant="primary" type="submit">
                {L(locale, 'Save', 'שמירה')}
              </Button>
            </FormActions>
          </Form>
        </Card>
      </Demo>
    </>
  );
}

function Overlays({ locale }: { locale: Locale }) {
  const [sort, setSort] = React.useState('newest');
  return (
    <>
      <Demo title={L(locale, 'Dialog', 'חלון')}>
        <Dialog>
          <DialogTrigger render={<Button variant="secondary" />}>{L(locale, 'Invite a student', 'הזמנת תלמיד')}</DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{L(locale, 'Invite a student', 'הזמנת תלמיד')}</DialogTitle>
              <DialogDescription>{L(locale, 'They get an e-mail with a link to the course.', 'יישלח מייל עם קישור לקורס.')}</DialogDescription>
            </DialogHeader>
            <DialogBody>
              <Field>
                <FieldLabel>{L(locale, 'E-mail', 'מייל')}</FieldLabel>
                <Input type="email" dir="ltr" className="rtl:text-end" />
              </Field>
            </DialogBody>
            <DialogFooter>
              <Button variant="primary" size="lg">
                {L(locale, 'Send invitation', 'שליחת ההזמנה')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog>
          <DialogTrigger render={<Button variant="danger-ghost" />}>{L(locale, 'Delete course', 'מחיקת הקורס')}</DialogTrigger>
          <DialogContent size="sm">
            <DialogHeader>
              <DialogTitle>{L(locale, 'Delete this course?', 'למחוק את הקורס?')}</DialogTitle>
              <DialogDescription>{L(locale, '532 students lose access. This cannot be undone.', '532 תלמידים יאבדו גישה. אי אפשר לבטל.')}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="danger" size="lg">
                {L(locale, 'Delete course', 'מחיקת הקורס')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </Demo>
      <Demo title={L(locale, 'Sheet', 'חלונית')}>
        <Sheet>
          <SheetTrigger render={<Button variant="secondary" />}>{L(locale, 'Filters', 'סינון')}</SheetTrigger>
          <SheetContent title={L(locale, 'Filters', 'סינון')} description={L(locale, '3 courses match', '3 קורסים מתאימים')}>
            <Fieldset render={<RadioGroup defaultValue="all" />}>
              <FieldsetLegend>{L(locale, 'Level', 'רמה')}</FieldsetLegend>
              {[
                ['all', L(locale, 'All levels', 'כל הרמות')],
                ['beginner', L(locale, 'Beginner', 'מתחילים')],
              ].map(([v, label]) => (
                <FieldInline key={v}>
                  <Radio value={v} />
                  <FieldLabel>{label}</FieldLabel>
                </FieldInline>
              ))}
            </Fieldset>
          </SheetContent>
        </Sheet>
        <Sheet>
          <SheetTrigger render={<Button variant="secondary" />}>{L(locale, 'Sheet from the bottom', 'חלונית מלמטה')}</SheetTrigger>
          <SheetContent side="bottom" title={L(locale, 'Share the course', 'שיתוף הקורס')}>
            <div className="flex flex-col gap-2 *:w-full">
              <Button variant="secondary">
                <Copy aria-hidden />
                {L(locale, 'Copy link', 'העתקת קישור')}
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      </Demo>
      <Demo title={L(locale, 'Dropdown menu', 'תפריט')}>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="secondary" />}>
            {L(locale, 'Actions', 'פעולות')}
            <MoreHorizontal aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem>
              <Pencil aria-hidden />
              {L(locale, 'Edit', 'עריכה')}
            </DropdownMenuItem>
            <DropdownMenuItem>
              <Copy aria-hidden />
              {L(locale, 'Duplicate', 'שכפול')}
            </DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>{L(locale, 'Move to', 'העברה אל')}</DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuItem>{L(locale, 'Part 1', 'פרק 1')}</DropdownMenuItem>
                <DropdownMenuItem>{L(locale, 'Part 2', 'פרק 2')}</DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="danger">
              <Trash2 aria-hidden />
              {L(locale, 'Delete', 'מחיקה')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" />}>{L(locale, 'Sort', 'מיון')}</DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel>{L(locale, 'Sort by', 'מיון לפי')}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={sort} onValueChange={setSort}>
              <DropdownMenuRadioItem value="newest">{L(locale, 'Newest', 'החדשים')}</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="popular">{L(locale, 'Most students', 'הכי הרבה תלמידים')}</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuCheckboxItem defaultChecked>{L(locale, 'Show drafts', 'להציג טיוטות')}</DropdownMenuCheckboxItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </Demo>
      <Demo title={L(locale, 'Popover and tooltip', 'חלונית קופצת ורמז')}>
        <Popover>
          <PopoverTrigger render={<Button variant="secondary" />}>{L(locale, 'What is a cohort?', 'מה זה מחזור?')}</PopoverTrigger>
          <PopoverContent>
            <PopoverTitle>{L(locale, 'Cohorts', 'מחזורים')}</PopoverTitle>
            <PopoverDescription>{L(locale, 'Students who start together and get the same lesson dates.', 'תלמידים שמתחילים יחד ומקבלים את אותם מועדי שיעורים.')}</PopoverDescription>
          </PopoverContent>
        </Popover>
        <Tooltip>
          <TooltipTrigger render={<Button variant="ghost" />}>{L(locale, 'Hover or focus me', 'רחפו או התמקדו כאן')}</TooltipTrigger>
          <TooltipContent>{L(locale, 'Tooltips also open on keyboard focus.', 'רמזים נפתחים גם במיקוד מהמקלדת.')}</TooltipContent>
        </Tooltip>
      </Demo>
      <Demo title={L(locale, 'Toast', 'הודעה קופצת')}>
        <Button variant="secondary" onClick={() => toast.success(L(locale, 'Course saved', 'הקורס נשמר'))}>
          {L(locale, 'Show a toast', 'להציג הודעה')}
        </Button>
        <Button
          variant="secondary"
          onClick={() => toast(L(locale, 'Lesson moved to part 2', 'השיעור הועבר לפרק 2'), { action: { label: L(locale, 'Undo', 'ביטול'), onClick: () => {} } })}
        >
          {L(locale, 'Toast with undo', 'הודעה עם ביטול')}
        </Button>
      </Demo>
    </>
  );
}

function Feedback({ locale }: { locale: Locale }) {
  return (
    <>
      <Demo title={L(locale, 'Badges', 'תגיות')}>
        <Badge>{L(locale, 'Draft', 'טיוטה')}</Badge>
        <Badge tone="brand">{L(locale, 'New', 'חדש')}</Badge>
        <Badge tone="success" dot>
          {L(locale, 'Published', 'פורסם')}
        </Badge>
        <Badge tone="warning" dot>
          {L(locale, 'Payment due', 'ממתין לתשלום')}
        </Badge>
        <Badge tone="danger" dot>
          {L(locale, 'Refunded', 'הוחזר')}
        </Badge>
        <Badge tone="info">{L(locale, 'Scheduled', 'מתוזמן')}</Badge>
        <Badge tone="outline">{L(locale, '24 lessons', '24 שיעורים')}</Badge>
      </Demo>
      <Demo title={L(locale, 'Alerts', 'התראות')} className="grid w-full gap-3">
        <Alert tone="info" title={L(locale, 'Payments are in test mode', 'התשלומים במצב בדיקה')}>
          {L(locale, 'No card is charged until you switch Stripe to live.', 'שום כרטיס לא מחויב עד שמעבירים את Stripe למצב אמיתי.')}
        </Alert>
        <Alert tone="success" title={L(locale, 'Your school is live', 'בית הספר באוויר')} />
        <Alert tone="warning" title={L(locale, 'E-mail is not set up', 'המייל לא מוגדר')} action={<Button size="sm">{L(locale, 'Set up e-mail', 'להגדרת המייל')}</Button>}>
          {L(locale, 'Students do not get receipts or password links yet.', 'התלמידים עוד לא מקבלים קבלות או קישורי סיסמה.')}
        </Alert>
        <Alert tone="danger" title={L(locale, 'The payment failed', 'התשלום נכשל')}>
          {L(locale, 'The card was declined. Nothing was charged.', 'הכרטיס נדחה. שום סכום לא חויב.')}
        </Alert>
      </Demo>
      <Demo title={L(locale, 'Progress', 'התקדמות')} className="grid w-full items-center gap-6 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
        <Progress value={62} label={L(locale, 'Course progress', 'התקדמות בקורס')} showValue />
        <ProgressRing value={62} label={L(locale, '62% done', '62% הושלמו')} />
        <ProgressRing value={100} label={L(locale, 'Finished', 'הושלם')} size={44} />
      </Demo>
      <Demo title={L(locale, 'Loading', 'טעינה')} className="grid w-full gap-4 sm:grid-cols-3">
        <Card className="gap-3 p-4">
          <Skeleton className="aspect-video w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </Card>
        <div className="flex items-center gap-2 text-fg-3">
          <Spinner />
          {L(locale, 'Loading lessons', 'טוען שיעורים')}
        </div>
      </Demo>
      <Demo title={L(locale, 'Empty state', 'מצב ריק')} className="grid w-full gap-4 md:grid-cols-2">
        <Card>
          <EmptyState
            art={art.sprout}
            title={L(locale, 'No courses yet', 'עוד אין קורסים')}
            description={L(locale, 'Create your first course; it stays private until you publish it.', 'יוצרים את הקורס הראשון; הוא נשאר פרטי עד שמפרסמים.')}
            action={
              <Button variant="primary" art={art.launch}>
                <Plus aria-hidden />
                {L(locale, 'New course', 'קורס חדש')}
              </Button>
            }
          />
        </Card>
        <Card>
          <EmptyState size="sm" art={art.search} title={L(locale, 'No results', 'אין תוצאות')} description={L(locale, 'Try another word.', 'כדאי לנסות מילה אחרת.')} />
        </Card>
      </Demo>
    </>
  );
}

function Navigation({ locale }: { locale: Locale }) {
  return (
    <>
      <Demo title={L(locale, 'Breadcrumb', 'נתיב ניווט')}>
        <Breadcrumb items={[{ label: L(locale, 'Courses', 'קורסים'), href: '#courses' }, { label: L(locale, 'Wheel throwing basics', 'יסודות העבודה באובניים'), href: '#course' }, { label: L(locale, 'Opening the clay', 'פתיחת החימר') }]} />
      </Demo>
      <Demo title={L(locale, 'Tabs', 'לשוניות')} className="grid w-full gap-8">
        <Tabs defaultValue="lessons">
          <TabsList aria-label={L(locale, 'Course', 'קורס')}>
            <Tab value="lessons">{L(locale, 'Lessons', 'שיעורים')}</Tab>
            <Tab value="students">{L(locale, 'Students', 'תלמידים')}</Tab>
            <Tab value="settings">{L(locale, 'Settings', 'הגדרות')}</Tab>
          </TabsList>
          <TabsPanel value="lessons" className="text-fg-2">
            {L(locale, '24 lessons in 4 parts.', '24 שיעורים ב־4 פרקים.')}
          </TabsPanel>
          <TabsPanel value="students" className="text-fg-2">
            1,284
          </TabsPanel>
          <TabsPanel value="settings" className="text-fg-2">
            {L(locale, 'Price, visibility and certificate.', 'מחיר, נראות ותעודה.')}
          </TabsPanel>
        </Tabs>
        <Tabs defaultValue="overview">
          <TabsList variant="line" aria-label={L(locale, 'Sections', 'חלקים')}>
            <Tab value="overview">{L(locale, 'Overview', 'סקירה')}</Tab>
            <Tab value="content">{L(locale, 'Content', 'תוכן')}</Tab>
            <Tab value="reviews">{L(locale, 'Reviews', 'ביקורות')}</Tab>
          </TabsList>
          <TabsPanel value="overview" className="text-fg-2">
            {L(locale, 'The line style suits a page with sections.', 'סגנון הקו מתאים לדף עם חלקים.')}
          </TabsPanel>
          <TabsPanel value="content" />
          <TabsPanel value="reviews" />
        </Tabs>
      </Demo>
      <Demo title={L(locale, 'Accordion', 'אקורדיון')} className="w-full max-w-prose">
        <Accordion defaultValue={['a']} className="w-full">
          <AccordionItem value="a">
            <AccordionTrigger meta={L(locale, '3 lessons', '3 שיעורים')}>{L(locale, 'Before the wheel', 'לפני האובניים')}</AccordionTrigger>
            <AccordionPanel>{L(locale, 'Welcome, wedging and setting up your wheel.', 'ברוכים הבאים, לישה והכנת האובניים.')}</AccordionPanel>
          </AccordionItem>
          <AccordionItem value="b">
            <AccordionTrigger meta={L(locale, '3 lessons', '3 שיעורים')}>{L(locale, 'Centring and opening', 'מירכוז ופתיחה')}</AccordionTrigger>
            <AccordionPanel>{L(locale, 'Centring step by step, then opening the clay.', 'מירכוז שלב אחר שלב, ואז פתיחת החימר.')}</AccordionPanel>
          </AccordionItem>
        </Accordion>
      </Demo>
      <Demo title={L(locale, 'Pagination', 'מעבר בין עמודים')} className="w-full">
        <Pagination page={4} count={12} hrefFor={(p) => `?page=${p}`} className="w-full" />
      </Demo>
      <Demo title={L(locale, 'Avatars', 'תמונות פרופיל')}>
        <Avatar name="Dana Levi" size="sm" />
        <Avatar name="Maya Cohen" />
        <Avatar name="דנה לוי" size="lg" />
      </Demo>
    </>
  );
}

interface Student {
  id: string;
  name: string;
  email: string;
  course: string;
  progress: number;
  joined: string;
}

function Data({ locale }: { locale: Locale }) {
  const rows: Student[] = [
    { id: '1', name: L(locale, 'Dana Levi', 'דנה לוי'), email: 'dana@example.com', course: L(locale, 'Wheel throwing basics', 'יסודות העבודה באובניים'), progress: 62, joined: L(locale, 'Nov 3', '3 בנוב׳') },
    { id: '2', name: L(locale, 'Eli Sade', 'אלי שדה'), email: 'eli@example.com', course: L(locale, 'Glazes from scratch', 'זיגוגים מאפס'), progress: 18, joined: L(locale, 'Nov 9', '9 בנוב׳') },
    { id: '3', name: L(locale, 'Rina Tal', 'רינה טל'), email: 'rina@example.com', course: L(locale, 'Hand-building at home', 'עבודה ידנית בבית'), progress: 100, joined: L(locale, 'Oct 21', '21 באוק׳') },
  ];
  const columns: Column<Student>[] = [
    {
      key: 'name',
      header: L(locale, 'Student', 'תלמיד'),
      primary: true,
      cell: (r) => (
        <span className="flex items-center gap-3">
          <Avatar name={r.name} size="sm" />
          <span className="flex min-w-0 flex-col">
            <span>{r.name}</span>
            <span className="text-sm font-normal text-fg-3">
              <Ltr>{r.email}</Ltr>
            </span>
          </span>
        </span>
      ),
    },
    { key: 'course', header: L(locale, 'Course', 'קורס'), cell: (r) => r.course },
    { key: 'progress', header: L(locale, 'Progress', 'התקדמות'), align: 'center', cell: (r) => <span className="num">{r.progress}%</span> },
    { key: 'joined', header: L(locale, 'Joined', 'הצטרפות'), align: 'center', cell: (r) => r.joined },
    {
      key: 'actions',
      header: <span className="sr-only">{L(locale, 'Actions', 'פעולות')}</span>,
      actions: true,
      cell: (r) => (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="plain" size="icon-sm" aria-label={L(locale, `Actions for ${r.name}`, `פעולות עבור ${r.name}`)} />}>
            <MoreHorizontal aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>{L(locale, 'Open', 'פתיחה')}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];
  return (
    <>
      <Demo title={L(locale, 'Data table (stacks on a phone)', 'טבלת נתונים (נערמת בטלפון)')} className="w-full">
        <Card className="w-full overflow-hidden">
          <DataTable caption={L(locale, 'Students', 'תלמידים')} columns={columns} rows={rows} rowKey={(r) => r.id} />
        </Card>
        <Card className="w-full max-w-sm overflow-hidden">
          <DataTable caption={L(locale, 'Students in a narrow panel', 'תלמידים בחלונית צרה')} columns={columns} rows={rows.slice(0, 2)} rowKey={(r) => r.id} />
        </Card>
      </Demo>
      <Demo title={L(locale, 'Stat tiles', 'כרטיסי מספרים')} className="grid w-full gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatTile art={art.cap} label={L(locale, 'Students', 'תלמידים')} detail={L(locale, 'this month', 'החודש')} value="312" trend={{ label: '+18%', direction: 'up' }} />
        <StatTile art={art.payments} label={L(locale, 'Sales', 'מכירות')} detail={L(locale, 'this month', 'החודש')} value={L(locale, '$9,870', '₪36,520')} trend={{ label: '-4%', direction: 'down' }} />
        <StatTile art={art.email} label={L(locale, 'Unanswered questions', 'שאלות בלי מענה')} detail={L(locale, 'oldest 3 days ago', 'הוותיקה לפני 3 ימים')} value="7" tone="warning" render={<a href="#questions" />} />
      </Demo>
      <Demo title={L(locale, 'Cards', 'כרטיסים')} className="grid w-full gap-4 md:grid-cols-2">
        <Card>
          <CardHeader title={L(locale, 'Payments', 'תשלומים')} description={L(locale, 'Stripe, test mode', 'Stripe, מצב בדיקה')} action={<Badge tone="warning">{L(locale, 'Test', 'בדיקה')}</Badge>} />
          <CardBody className="text-fg-2">{L(locale, 'Payments go straight to your own account.', 'התשלומים נכנסים ישירות לחשבון שלך.')}</CardBody>
          <CardFooter>
            <Button size="sm">{L(locale, 'Open Stripe', 'לפתיחת Stripe')}</Button>
          </CardFooter>
        </Card>
        <Card>
          <CardHeader title={L(locale, 'Page header', 'כותרת דף')} />
          <CardBody>
            <PageHeader level={2} title={L(locale, 'Students', 'תלמידים')} meta={L(locale, '3,867 in 5 courses', '3,867 ב־5 קורסים')} actions={<Button variant="primary">{L(locale, 'Invite', 'הזמנה')}</Button>} />
          </CardBody>
        </Card>
      </Demo>
    </>
  );
}

function ContentMedia({ locale }: { locale: Locale }) {
  return (
    <>
      <Demo title={L(locale, 'Video frame', 'מסגרת וידאו')} className="w-full max-w-3xl">
        <VideoFrame provider="youtube" embedUrl="https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ" title={L(locale, 'Opening the clay', 'פתיחת החימר')} duration="9:00" />
      </Demo>
      <Demo title={L(locale, 'Rich text', 'טקסט עשיר')} className="w-full">
        <Prose
          dangerouslySetInnerHTML={{
            __html:
              content[locale].lesson.body +
              (locale === 'he'
                ? '<pre><code>clay = 1kg\nwater = 0.1l</code></pre><p>קובץ: <code>glaze-recipes.pdf</code>, <a href="#x">קישור לדוגמה</a>.</p>'
                : '<pre><code>clay = 1kg\nwater = 0.1l</code></pre><p>File: <code>glaze-recipes.pdf</code>, <a href="#x">an example link</a>.</p>'),
          }}
        />
      </Demo>
      <Demo title={L(locale, 'Text that keeps its direction', 'טקסט ששומר על הכיוון שלו')}>
        <p className="text-base text-fg-2">
          {L(locale, 'Call us on ', 'אפשר להתקשר ל־')}
          <Ltr>+972 50-123-4567</Ltr>
          {L(locale, ' or write to ', ' או לכתוב ל־')}
          <Ltr>hello@maya.example</Ltr>
        </p>
      </Demo>
    </>
  );
}

function BrandTokens({ locale }: { locale: Locale }) {
  const samples = ['#0f7b6c', '#2563eb', '#e11d48', '#ca8a04', '#7c3aed', '#111827', '#ffffff'];
  return (
    <>
      <Demo title={L(locale, 'One colour, every shade', 'צבע אחד, כל הגוונים')} className="grid w-full gap-3">
        {samples.map((hex) => {
          const light = deriveBrand(hex, 'light');
          const dark = deriveBrand(hex, 'dark');
          return (
            <div key={hex} className="grid gap-3 rounded-lg border border-line p-3 sm:grid-cols-[6rem_1fr_1fr]">
              <Ltr className="num self-center text-sm text-fg-2">{hex}</Ltr>
              {[light, dark].map((tk, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2 rounded-md p-2" style={{ background: i ? '#1c1b19' : '#ffffff' }}>
                  <span className="rounded-full px-3 py-1.5 text-sm font-medium" style={{ background: tk.brand, color: tk.onBrand }}>
                    {L(locale, 'Buy', 'לקנייה')} {contrastRatio(tk.brand, tk.onBrand).toFixed(1)}
                  </span>
                  <span className="rounded-full px-3 py-1.5 text-sm" style={{ background: tk.brandSoft, color: tk.onBrandSoft }}>
                    {L(locale, 'Selected', 'נבחר')}
                  </span>
                  <span className="text-sm underline" style={{ color: tk.brandText }}>
                    {L(locale, 'Link', 'קישור')} {contrastRatio(tk.brandText, i ? '#1c1b19' : '#ffffff').toFixed(1)}
                  </span>
                </div>
              ))}
            </div>
          );
        })}
      </Demo>
      <Demo title={L(locale, 'Type scale', 'סולם הטקסט')} className="flex w-full flex-col items-start gap-2">
        {(
          [
            ['3xl', 'text-3xl'],
            ['2xl', 'text-2xl'],
            ['xl', 'text-xl'],
            ['lg', 'text-lg'],
            ['md', 'text-md'],
            ['base', 'text-base'],
            ['sm', 'text-sm'],
            ['xs', 'text-xs'],
          ] as const
        ).map(([size, cls]) => (
          <p key={size} className={`${cls} text-fg`}>
            <span className="num me-3 inline-block w-10 text-xs text-fg-3">{size}</span>
            {L(locale, 'Learn pottery at home', 'ללמוד קדרות בבית')}
          </p>
        ))}
      </Demo>
      <Demo title={L(locale, 'Surfaces and text', 'משטחים וטקסט')} className="grid w-full grid-cols-2 gap-3 sm:grid-cols-4">
        {['bg-canvas', 'bg-surface', 'bg-surface-2', 'bg-surface-3', 'bg-brand-soft', 'bg-success-soft', 'bg-warning-soft', 'bg-danger-soft'].map((cls) => (
          <div key={cls} className={`flex h-20 flex-col justify-end rounded-lg border border-line p-3 ${cls}`}>
            <span className="text-sm text-fg">{cls.replace('bg-', '')}</span>
            <span className="text-xs text-fg-3">fg-3</span>
          </div>
        ))}
      </Demo>
    </>
  );
}

export function ComponentGroup({ group, locale }: { group: Group; locale: Locale }) {
  switch (group) {
    case 'actions':
      return <Actions locale={locale} />;
    case 'forms':
      return <Forms locale={locale} />;
    case 'overlays':
      return <Overlays locale={locale} />;
    case 'feedback':
      return <Feedback locale={locale} />;
    case 'navigation':
      return <Navigation locale={locale} />;
    case 'data':
      return <Data locale={locale} />;
    case 'content':
      return <ContentMedia locale={locale} />;
    case 'brand':
      return <BrandTokens locale={locale} />;
    case 'surfaces':
      return <Surfaces locale={locale} />;
  }
}
