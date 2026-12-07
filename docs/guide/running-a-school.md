# Run your school

This page covers the daily work of owners and admins: courses, lessons,
quizzes, certificates, people, invitations, live sessions and announcements.
Selling is in [Payments](payments.md). All admin pages are under
`/<locale>/admin/`.

## Courses

**Admin → Courses** lists every course. Drag courses to set their order in the
catalogue. **New course** asks for a title, a web address (the slug, for
example `intro-to-design`, giving `/courses/intro-to-design`) and the main
language.

The course editor has these parts:

- **Details.** Title and description in each language, web address, main
  language, and a cover picture (JPG, PNG or WebP, up to 4 MB).
- **Sections and lessons.** Add sections, then lessons inside them. Drag to
  reorder, or move a lesson to another section. Each section and lesson is
  either a draft or published. Mark a lesson as a **free preview** to let
  visitors open it without an account.
- **Quizzes.** Lesson quizzes and a final quiz for the whole course.
- **Preview** and **Publish.** Publishing warns you about lessons that are
  still drafts and offers to publish them too.

A course is a draft, published or archived. Learners see only published
courses, sections and lessons. **Archive** hides a course from the catalogue
and keeps its certificates valid. **Delete** removes a course and its
learners' progress for good; a course with orders or certificates can only be
archived.

Saves use a revision number. If someone else saved the same course in the
meantime, the editor reloads and keeps your work on top of the latest
version.

## Lessons

The lesson editor saves automatically. A lesson is a list of blocks:

| Block | Notes |
| --- | --- |
| Paragraph, heading, list | Plain text with structure |
| Callout | A note, tip or warning box |
| Code | Code with an optional language name |
| Link | An `https://` link with its text |
| Picture | An uploaded image with alt text |
| File to download | An uploaded PDF or plain-text file |
| Video | A YouTube or Vimeo link, an uploaded video, or a Bunny Stream, Mux or Cloudflare Stream video |

Pictures and files to download are limited to 4 MB each. They are served only to people who
may see the lesson.

Videos must be YouTube (watch, short, shorts, live or embed links) or Vimeo
links. YouTube plays through its privacy-enhanced domain. The player loads only
when the learner presses play. A video block can also hold an uploaded video (MP4, MOV, MKV or WebM, up to
4 GiB, three hours and 4K). The school converts it on your server into
streaming versions up to 720p and plays it only to people who may see the
lesson, through private links that expire after four minutes. You can add
WebVTT subtitles and show the learner's e-mail over the video. Bunny Stream,
Mux and Cloudflare Stream can be connected instead under **Admin → Media**,
which also chooses local disk or S3-compatible storage for uploads.

Each lesson can have an English and a Hebrew version. Until you write the
second version, learners who read that language see the main-language lesson.
**Write a Hebrew version** (or English) starts a copy you can translate.

## Progress

- A text lesson is complete when the learner marks it complete.
- A video lesson completes on its own when every video in it has been watched
  to 90 percent and its required quizzes are passed.
- The learner dashboard resumes at the most recently visited unfinished lesson.
- Course progress is the share of published lessons completed.

## Quizzes

A quiz belongs to a lesson or to the whole course (a final quiz). Each quiz has
1 to 100 questions of these kinds:

- one correct answer;
- several correct answers (the learner must pick exactly the right set);
- true or false;
- short written answer (you list accepted answers; letter case and extra spaces
  do not matter).

Set a pass mark (percent) and the number of attempts allowed (1 to 100). A
**required** quiz must be passed before the lesson or course counts as done.
Every question has equal weight. Editing a quiz creates a new version, which
gives learners their attempts again and keeps earlier results.

## Certificates

When a learner completes every published lesson and passes every required
quiz, the school issues one certificate for the course. It records the
learner's name, the course title, the school name and colour, and the
learner's language.

Learners find their certificates under **Certificates** and download them as
PDF. Each PDF prints the address of a public verification page,
`/<locale>/verify/<certificate-id>`, where anyone can check it. Hebrew and
mixed Hebrew-English names print in the right direction.

## People

**Admin → People** (`/admin/users`) has three tabs.

- **People.** Search by name or e-mail. For each account you can change the
  role, deactivate or reactivate it, delete it, or create a password reset
  link to send yourself (it works once and expires after an hour). Accounts
  with orders can only be deactivated. Changing a role or deactivating signs
  the person out everywhere. Only owners can manage owners and admins.
- **Invitations.** See each invitation's state: waiting, accepted, revoked or
  expired. Revoke one that is still waiting.
- **Activity.** Every change to people, invitations and settings, newest first.

### Invitations

**Invite someone** creates a link and a code. Choose:

- an optional e-mail address (then only that person can use it);
- the role (learner by default; only owners can invite admins or owners);
- an optional course that the person gets when they join;
- how long it is valid (1 to 30 days, 7 by default);
- whether to e-mail it (needs [e-mail](email.md)).

The link and code are shown only once. Share either one; the code can be typed
on the sign-up page. Invitations work in every sign-up mode, and they are the
only way in when sign-up is **By invitation**.

## Live sessions

**Admin → Live sessions** (`/admin/events`) schedules online sessions:

- a title in one or both languages and a meeting link (`https://`);
- the start time in your time zone and the length in minutes;
- one session or a repeating series (every N days, up to 52 sessions);
- who sees it: everyone, or the learners of one course;
- a reminder N minutes before (0 turns it off).

Learners see sessions on the **Live sessions** calendar in their own time
zone, with a **Join** link and a calendar file for the whole series. Reminders
arrive as a notification and, when e-mail is configured, as an e-mail. Public
session reminders go to every account; course session reminders go to that
course's learners. Editing or deleting a series cancels its pending reminders.

## Announcements

**Admin → Announcements** sends a short notice to everyone, to everyone with
access to one course, or to one person. Write it in one or both languages.
Each recipient gets an in-app notification and, when e-mail is configured, an
e-mail.

## What learners see

| Page | Contents |
| --- | --- |
| Home and catalogue | The public home page, a searchable catalogue and course pages with the syllabus and the buy or enrol box |
| Dashboard | Continue learning, upcoming live sessions, latest news, certificates |
| My courses | Every course the learner has access to, with progress |
| Lesson player | The lesson, the course outline, previous and next, quizzes and completion |
| Certificates | Earned certificates with PDF download and public page |
| Notifications | Access, reminder, certificate and announcement notices; mark read or dismiss |
| Live sessions | The month calendar |
| Profile | Name, language, theme (like my device, light or dark), password, sign out other devices |

## Analytics

**Admin → Analytics** shows, for a period (30 days by default) and optionally
one course: revenue per day and currency after refunds, order count,
enrolments, active learners, certificates issued, completion rate per course,
and lesson-by-lesson drop-off.
