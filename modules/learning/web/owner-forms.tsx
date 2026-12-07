'use client';
/** The owner's create and edit windows for teaching: course details, instructors, groups, members and course access. */
import { type InterfaceLocale } from '../../../platform/i18n/locales';
import { useTranslations } from 'next-intl';
import { FileText, Plus } from 'lucide-react';
import { Button, Field, FieldLabel, Input, Textarea } from '@platform/ui';
import { str } from './form';
import { Pick, type Option } from './pick';
import { DialogForm, PanelForm } from './owner-kit';

export function CourseDetailsForm({
  courseId,
  revision,
  locale,
  title,
  description,
}: {
  courseId: string;
  revision: number;
  locale: InterfaceLocale;
  title: string;
  description: string;
}) {
  const t = useTranslations('learning');
  return (
    <PanelForm
      title={t('details')}
      icon={<FileText aria-hidden />}
      path="learning/details"
      label={t('save')}
      payload={(f) => ({
        courseId,
        revision,
        locale,
        title: str(f, 'title'),
        description: str(f, 'description'),
      })}
    >
      <Field>
        <FieldLabel>{t('courseTitle')}</FieldLabel>
        <Input name="title" defaultValue={title} maxLength={200} required />
      </Field>
      <Field>
        <FieldLabel>{t('description')}</FieldLabel>
        <Textarea name="description" defaultValue={description} rows={6} maxLength={8000} />
      </Field>
    </PanelForm>
  );
}

/** "Assign instructor": a quiet button in the instructors panel that opens a window. */
export function AssignInstructor({ courseId, people }: { courseId: string; people: Option[] }) {
  const t = useTranslations('learning');
  if (!people.length) return null;
  return (
    <DialogForm
      trigger={
        <Button variant="secondary" size="sm">
          <Plus aria-hidden />
          {t('assignShort')}
        </Button>
      }
      title={t('assign')}
      description={t('assignText')}
      submit={t('assign')}
      path="admin/learning/instructor"
      payload={(f) => ({ courseId, userId: str(f, 'person'), assigned: true })}
    >
      <Pick name="person" label={t('instructor')} options={people} />
    </DialogForm>
  );
}

export function NewGroup({ large }: { large?: boolean }) {
  const t = useTranslations('learning');
  return (
    <DialogForm
      trigger={
        <Button variant="primary" size={large ? 'lg' : undefined}>
          <Plus aria-hidden />
          {t('newGroup')}
        </Button>
      }
      title={t('newGroup')}
      description={t('newGroupText')}
      submit={t('newGroup')}
      done={t('groupCreated')}
      path="admin/groups/create"
      payload={(f) => ({ name: str(f, 'name') })}
    >
      <Field>
        <FieldLabel>{t('groupName')}</FieldLabel>
        <Input name="name" required maxLength={150} autoFocus />
      </Field>
    </DialogForm>
  );
}

export function AddMember({ groupId, people }: { groupId: string; people: Option[] }) {
  const t = useTranslations('learning');
  if (!people.length) return null;
  return (
    <DialogForm
      trigger={
        <Button variant="secondary" size="sm">
          <Plus aria-hidden />
          {t('addMember')}
        </Button>
      }
      title={t('addMember')}
      description={t('addMemberText')}
      submit={t('addMember')}
      path="admin/groups/member"
      payload={(f) => ({ groupId, userId: str(f, 'person'), add: true })}
    >
      <Pick name="person" label={t('member')} options={people} />
    </DialogForm>
  );
}

export function GrantCourse({ groupId, courses }: { groupId: string; courses: Option[] }) {
  const t = useTranslations('learning');
  if (!courses.length) return null;
  return (
    <DialogForm
      trigger={
        <Button variant="secondary" size="sm">
          <Plus aria-hidden />
          {t('grantShort')}
        </Button>
      }
      title={t('grant')}
      description={t('grantText')}
      submit={t('grant')}
      path="admin/groups/grant"
      payload={(f) => ({
        groupId,
        courseId: str(f, 'course'),
        startsAt: str(f, 'date') ? new Date(str(f, 'date') + 'T00:00:00Z').toISOString() : null,
        add: true,
      })}
    >
      <Pick name="course" label={t('course')} options={courses} />
      <Field>
        <FieldLabel>{t('groupStart')}</FieldLabel>
        <Input name="date" type="date" dir="ltr" className="sm:max-w-48" />
      </Field>
    </DialogForm>
  );
}
