'use client';

import { type InterfaceLocale } from '../../../platform/i18n/locales';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { UserPlus } from 'lucide-react';
import {
  Alert,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Field,
  FieldDescription,
  FieldInline,
  FieldLabel,
  Fieldset,
  FieldsetLegend,
  Form,
  FormRow,
  InfoTip,
  Input,
  Ltr,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  RadioCard,
  RadioGroup,
  Switch,
  art,
} from '@platform/ui';
import { api } from '../../../platform/http/client';
import { call, origin, type ApiFailure } from '../../../platform/http/browser';
import { CopyField, FailureAlert } from './client';

type Locale = InterfaceLocale;
type Role = 'owner' | 'admin' | 'instructor' | 'learner';
type Issued = { url: string; code: string; delivery: 'link_only' | 'queued' | 'not_configured'; email?: string };
const NO_COURSE = 'none';
const DAYS = [1, 3, 7, 14, 30];

export function InviteDialog({
  locale,
  courses,
  mail,
  owner,
}: {
  locale: Locale;
  courses: { id: string; title: string }[];
  mail: boolean;
  owner: boolean;
}) {
  const t = useTranslations('accounts.invite');
  const tr = useTranslations('accounts.roles');
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<Role>('learner');
  const [course, setCourse] = useState(NO_COURSE);
  const [days, setDays] = useState('7');
  const [send, setSend] = useState(false);
  const [email, setEmail] = useState('');
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [issued, setIssued] = useState<Issued | null>(null);
  const roles: Role[] = owner ? ['learner', 'instructor', 'admin', 'owner'] : ['learner'];

  function reset(next: boolean) {
    setOpen(next);
    if (!next) {
      setIssued(null);
      setFailure(null);
      setEmail('');
      setSend(false);
      setRole('learner');
      setCourse(NO_COURSE);
      setDays('7');
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setFailure(null);
    const address = email.trim().toLowerCase();
    const result = await call(
      api(origin()).api.admin.accounts.invitations.$post({
        json: {
          locale,
          role,
          days: Number(days),
          sendEmail: send && Boolean(address),
          ...(address ? { email: address } : {}),
          ...(course !== NO_COURSE ? { courseId: course } : {}),
        },
      }),
    );
    setPending(false);
    if (!result.ok) return setFailure(result);
    setIssued({ ...result.data, email: address || undefined });
    router.refresh();
  }
  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogTrigger render={<Button variant="primary" art={art.people} />}>
        <UserPlus aria-hidden />
        {t('open')}
      </DialogTrigger>
      <DialogContent>
        {issued ? (
          <>
            <DialogHeader>
              <DialogTitle>{t('readyTitle')}</DialogTitle>
              <DialogDescription>{t('readyText', { days })}</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-5">
              {issued.delivery === 'queued' ? (
                <Alert tone="success" title={t('queued')}>
                  {t.rich('queuedText', { email: () => <Ltr>{issued.email}</Ltr> })}
                </Alert>
              ) : issued.delivery === 'not_configured' ? (
                <Alert tone="warning" title={t('notSent')}>
                  {t('notSentText')}
                </Alert>
              ) : (
                <Alert tone="info" title={t('linkOnly')}>
                  {t('linkOnlyText')}
                </Alert>
              )}
              <CopyField label={t('link')} value={issued.url} />
              <CopyField label={t('code')} value={issued.code} description={<FieldDescription>{t('codeText')}</FieldDescription>} />
            </DialogBody>
            <DialogFooter>
              <Button variant="primary" size="lg" onClick={() => reset(false)}>
                {t('done')}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <Form method="post" onSubmit={submit} className="gap-5">
            <DialogHeader>
              <DialogTitle>{t('title')}</DialogTitle>
              <DialogDescription>{t('text')}</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-5">
              <Field>
                <span className="flex items-center gap-1">
                  <FieldLabel optional={t('optional')}>{t('email')}</FieldLabel>
                  <InfoTip about={t('email')}>{t('emailText')}</InfoTip>
                </span>
                <Input
                  type="email"
                  dir="ltr"
                  className="text-start rtl:text-end"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="off"
                  placeholder="name@example.com"
                />
              </Field>
              {roles.length > 1 ? (
                <Fieldset className="flex flex-col gap-2">
                  <FieldsetLegend className="text-sm font-medium text-fg">{t('role')}</FieldsetLegend>
                  <RadioGroup value={role} onValueChange={(v) => setRole(v as Role)} className="grid gap-2 sm:grid-cols-2">
                    {roles.map((r) => (
                      <RadioCard key={r} value={r} title={tr(r)} description={t('roleLines.' + r)} className="p-3" />
                    ))}
                  </RadioGroup>
                </Fieldset>
              ) : null}
              <FormRow>
                <Field>
                  <span className="flex items-center gap-1">
                    <FieldLabel>{t('course')}</FieldLabel>
                    <InfoTip about={t('course')}>{courses.length ? t('courseText') : t('noCourses')}</InfoTip>
                  </span>
                  <Select
                    value={course}
                    onValueChange={(v) => setCourse(String(v))}
                    items={[{ value: NO_COURSE, label: t('noCourse') }, ...courses.map((c) => ({ value: c.id, label: c.title }))]}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_COURSE}>{t('noCourse')}</SelectItem>
                      {courses.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel>{t('expires')}</FieldLabel>
                  <Select value={days} onValueChange={(v) => setDays(String(v))} items={DAYS.map((d) => ({ value: String(d), label: t('days', { days: d }) }))}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DAYS.map((d) => (
                        <SelectItem key={d} value={String(d)}>
                          {t('days', { days: d })}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </FormRow>
              <FieldInline className="items-center justify-between gap-3 border-t border-line pt-4">
                <span className="flex items-center gap-1">
                  <FieldLabel className="font-medium">{t('send')}</FieldLabel>
                  <InfoTip about={t('send')}>{mail ? t('sendText') : t('sendUnavailable')}</InfoTip>
                </span>
                <Switch checked={send && mail} onCheckedChange={setSend} disabled={!mail || !email.trim()} />
              </FieldInline>
              <FailureAlert failure={failure} />
            </DialogBody>
            <DialogFooter>
              <Button variant="primary" size="lg" type="submit" disabled={pending}>
                {send && mail && email.trim() ? t('createAndSend') : t('create')}
              </Button>
            </DialogFooter>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  );
}
