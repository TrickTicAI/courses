# Courses and learning API

The catalogue, editor, learner progress, quizzes, certificates, events and notifications share the `courses` module. The live schema is available at `GET /api/openapi.json` under the Courses tag. The two route tables below cover every module endpoint.

## Calling the API

Use the same-origin Better Auth cookie. The server resolves the user and role from the session. Server-rendered calls to personal endpoints must forward the request cookie and bypass shared caches. The public catalogue and syllabus allow 30 seconds of shared caching. Lesson, media, calendar, editor and personal responses are private, except a published course's cover and a picture on a published page, which are public and cacheable for an hour.

```ts
import { api } from '@/platform/http/client';

const client = api(window.location.origin).api;
const response = await client.courses.catalogue[':slug'].$get({
  param: { slug: 'intro' }, query: { locale: 'he' },
});
if (response.status === 200) {
  const syllabus = await response.json();
}
```

Dynamic RPC segments use `[':id']` or `[':slug']`. The public/learner client starts at `client.courses`; the editor starts at `client.admin.courses`. Use `json`, `param` and `query` for the indicated inputs. Send query numbers as decimal strings. File responses can also be used as same-origin download or image URLs. The service functions exported by `index.ts` are server-only. Import the `Block`, `Curriculum`, `CourseInput` and `Locale` types with `import type` in client components.

Every success is HTTP 200. Bodies are JSON except for the three file endpoints. Unlisted parameters, bodies or query fields are unnecessary. Every `{id}` path parameter is a UUID, identifying the entity named in the row. `L` denotes the optional query `locale=en|he`, defaulting to the installation’s `site.locale`. Dates in responses are UTC ISO 8601 strings. The maximum request body is 6 MiB.

## Public and learner routes

All paths in this table start with **`/api/courses`**. The error section below gives the common response envelope and status codes. Enrolment means an active, unexpired grant to the published course.

| Method and path | Access | Query or JSON body | Success body | Additional failure conditions |
|---|---|---|---|---|
| GET /catalogue | Public | L, optional `q` string ≤200 | `CatalogItem[]` in catalogue order. Search is a case-insensitive substring of the localized title and description. | Common |
| GET /catalogue/{slug} | Public | L; path slug string 1–120 | `Syllabus` | 404 missing, draft or archived |
| GET /lessons/{id} | Public preview or enrolment | L | `LessonView` | 401 paid lesson without session, 403 without access, 404 if any ancestor is unpublished |
| GET /media/{id} | Anyone for a published course's cover or a picture on a published page; otherwise admin/owner, preview, or enrolment for a referenced published lesson, through one 307 redirect to a short-lived address bound to the session (`ticket`) | `w` (optional): a picture resized to the smallest stored width of at least `w` (320, 640, 960, 1280, 1920; never enlarged) | Original bytes with stored MIME, or WebP with `w`; images inline, documents as attachments; public pictures carry an `ETag` and answer `If-None-Match` with 304 | 404 if missing, unreferenced or inaccessible; 403 expired ticket |
| GET /mine/{id} | Session | L | One `LibraryItem`, or JSON `null` if this learner has no active grant to the published course | 401 |
| GET /mine | Session | L | `LibraryItem[]` for active, published courses | 401 |
| GET /{id}/progress | Enrolment | None; ID is the course | Ordered array of `{lessonId:UUID,completed:boolean,watched:Watch,lastAt:ISO string or null}`, including unvisited published lessons | 401/403/404 |
| POST /lessons/{id}/progress | Enrolment, including for a preview | L; JSON `{complete?:boolean,video?:{id:UUID,percent:int 0..100}}` | `{completed:boolean,watched:Watch,course:Progress}` | 400 unknown video, 401/403, 404 unpublished, 409 incomplete requirements |
| GET /{id}/quizzes | Enrolment | L; ID is the course ID | `LearnerQuiz[]` for course-level and published lesson quizzes | 401/403/404 |
| POST /quizzes/{id}/attempts | Enrolment | L; JSON `{requestId:UUID,version:positive int,answers:Answers}` | `Attempt` | 400 unknown question, 401/403/404, 409 stale version or attempt limit |
| GET /certificates | Session | None | Own `Certificate[]`, newest first | 401 |
| GET /certificates/{id}/verify | Public, with certificate UUID | None | `Certificate` | 404 unknown certificate |
| GET /certificates/{id}/pdf | Issued-to account | None | `application/pdf`, attachment | 401, 404 unknown or another learner’s certificate |
| GET /events | Public with optional session | L; required `from` and `to` ISO instants with timezone. Require from < to, at most 366 days. | `Occurrence[]` overlapping [from,to), sorted by start | 400 invalid range |
| GET /events/{id}/calendar | Public event or enrolment | L | `text/calendar; charset=utf-8` attachment for the entire series | 404 if missing or invisible |
| GET /notifications | Session | L; optional integer `limit` 1–100 (50), `offset` 0–100000 (0) | `{unread:int,items:Notice[]}`; unread covers every visible page | 401 |
| GET /notifications/latest | Session | L | `{unread:int,items:{id,kind,text,href,read,createdAt}[]}`: the newest five as sentences in the reader's language with where each leads, for the header bell's pop-up; `private, no-store` | 401 |
| GET /notifications/unread | Session | None | `{count:int}`: unread and not dismissed, for the header bell; `private, no-store` | 401 |
| PATCH /notifications/{id} | Recipient | JSON `{action:'read'\|'dismiss'}` | `{ok:true}` | 401, 404 missing or another user’s notice |

```ts
type UUID = string;
type Locale = 'en' | 'he';
type State = 'draft' | 'published';
type CourseStatus = State | 'archived';
type CatalogItem = {
  id: UUID; slug: string; title: string; description: string;
  status: CourseStatus; coverId: UUID | null; revision: number;
};
type Syllabus = {
  id: UUID; slug: string; title: string; description: string; coverId: UUID | null;
  sections: {id: UUID; title: string; lessons: {id: UUID; title: string; preview: boolean}[]}[];
};
type Watch = Record<UUID, number>;  // video block ID -> highest reported whole percentage
type LessonView = {
  id: UUID; courseId: UUID; title: string; blocks: Block[]; preview: boolean;
  titleLocale: Locale; blocksLocale: Locale;  // each field’s resolved language
  previousId: UUID | null; nextId: UUID | null; watched: Watch; completed: boolean;
};
type Progress = {
  completedLessons: number; totalLessons: number; percent: number;
  completed: boolean; resumeLessonId: UUID | null;
};
type Attempt = {
  id: UUID; correct: number; total: number; score: number;
  passed: boolean; version: number; createdAt: string;
};
type LearnerQuiz = {
  id: UUID; version: number; lessonId: UUID | null; title: string;
  required: boolean; passMark: number; attemptLimit: number; attempts: Attempt[];
  questions: {id: UUID; type: 'choice'|'multiple'|'boolean'|'short'; prompt: string;
              options: {id: UUID; label: string}[]}[];
};
type Certificate = {
  id: UUID; courseId: UUID; course: string; school: string; learner: string; locale: Locale; issuedAt: string;
};
type Occurrence = {
  id: UUID; n: number; courseId: UUID | null; title: string; url: string;
  startsAt: string; endsAt: string;
};
type Notice = {
  id: UUID; type: 'access'|'reminder'|'certificate'|'announcement'; title: string;
  reference: string; read: boolean; createdAt: string; mailStatus: 'queued'|'sent'|'not_configured';
};
```

## Administrative routes

All paths below start with **`/api/admin/courses`**. Every route requires the owner or admin role. A missing session returns 401 and a learner session returns 403. All requests use the common error envelope. An empty path in the typed client corresponds to the module root.

| Method and path | Query or JSON body | Success body | Additional failure conditions |
|---|---|---|---|
| GET / | L; optional `q` string ≤200 | `CatalogItem[]`, all statuses | Common |
| POST / | JSON `CourseInput` | `SavedCourse` | 400 invalid tree or asset, 409 slug/node conflict |
| GET /{id} | None | `Curriculum`, the full editable tree | 404 |
| PUT /{id} | JSON `CourseInput & {revision:positive int}` | `SavedCourse` | 400 invalid tree/asset, 404, 409 stale revision, slug/node conflict |
| DELETE /{id} | Required query `revision`, positive integer | `{ok:true}` | 404, 409 stale revision, retained order or certificate history |
| PUT /catalogue/order | JSON `{ids:UUID[]}`, all course IDs, once each; ≤10000 | `{ok:true}` | 409 catalogue changed or incomplete permutation |
| POST /media | JSON `MediaInput` | `{id:UUID,url:string,name:string,mimeType:string}` | 400 invalid bytes or metadata, 404 course, 413 too large |
| GET /{id}/quizzes | None; ID is the course | Array of `QuizInput & {id:UUID,version:int}` including grading keys | Common |
| POST /quizzes | JSON `QuizInput` | `{id:UUID,version:int}` | 400 lesson belongs to another course, 404 course or lesson |
| PUT /quizzes/{id} | JSON `QuizInput & {version:positive int}` | `{id:UUID,version:int}` | 400 lesson mismatch, 404 parent, 409 stale version, missing quiz or course changed |
| DELETE /quizzes/{id} | Required query `version`, positive integer | `{ok:true}` | 404 missing, 409 stale version |
| GET /events/series | None | Array of `EventInput & {id:UUID,version:int}` | Common |
| POST /events | JSON `EventInput` | `{id:UUID,version:int}` | 409 invalid course reference |
| PUT /events/{id} | JSON `EventInput & {version:positive int}` | `{id:UUID,version:int}` | 409 missing, stale version or invalid course reference |
| DELETE /events/{id} | Required query `version`, positive integer | `{ok:true}` | 409 missing or stale version |
| GET /people | Required `q` string 1–200 (name or email fragment; `%` and `_` are literal) | Up to 10 `{id,name,email}` ordered by name, for choosing one announcement recipient | 400 empty query |
| POST /announcements | L; JSON `{id:UUID,titles:TextCopy,courseId?:UUID,userId?:string}`; choose at most one target, user ID 1–255 chars | `{recipients:int}` | 400 invalid audience or empty text, 404 missing target |

### Editor, localization and block content

```ts
type Localized<T> = {en?: T; he?: T};
type TextCopy = Localized<string>;
type CourseInput = {
  slug: string; status: CourseStatus; defaultLocale: Locale; coverId: UUID | null;
  translations: Localized<{title?:string;description?:string}>;
  sections: {
    id: UUID; status: State; titles: TextCopy;
    lessons: {id: UUID; status: State; preview: boolean;
              translations: Localized<{title?:string;blocks?:Block[]}>}[];
  }[];
};
type Curriculum = CourseInput & {id:UUID;revision:number};
type SavedCourse = {id:UUID;revision:number;unpublishedLessons:UUID[]};
type Block =
  | {type:'paragraph';text:string}
  | {type:'heading';level:2|3|4;text:string}
  | {type:'list';ordered:boolean;items:string[]}
  | {type:'image';assetId:UUID;alt:string}
  | {type:'link';text:string;url:string}
  | {type:'code';code:string;language:string}
  | {type:'callout';tone:'info'|'tip'|'warning';text:string}
  | {type:'video';id:UUID;src:string}
  | {type:'attachment';assetId:UUID;label:string};
type MediaInput = {courseId:UUID;name:string;mimeType:
  'image/jpeg'|'image/png'|'image/webp'|'application/pdf'|'text/plain'; data:string};
```

- A slug is 1–120 lowercase ASCII letters/digits with optional single internal hyphens. Titles, headings, link labels and attachment labels are trimmed strings of 1–200 characters. Descriptions allow 8000 characters. Include the default language’s title and description, every default section title, and each default lesson’s title and blocks. The other locale may omit individual fields to inherit them. An explicitly empty description or block list stays empty.
- The array order is the display order. A course supports up to 200 sections, 500 lessons per section and 200 blocks per translated lesson, within the request size limit. Mint unique section and lesson UUIDs on creation. Keep them stable across saves, including moves between sections. Removing an item from the array deletes it and its dependent lesson data. Load the current revision before saving. On 409 reload and reconcile local changes before retrying. The returned revision is the next autosave baseline.
- Check draft descendants before publishing. `SavedCourse.unpublishedLessons` contains every lesson under a draft section and every draft lesson. Learners receive only published courses, sections and lessons. Previews require all three to be published. Use the full curriculum for an administrator’s draft preview.
- All blocks are structured, and extra attributes and unknown block types fail validation. Render strings as React text nodes, including code; paste handlers must convert incoming markup to supported blocks. Link and video URLs must use HTTPS, at most 2048 characters, with no username/password. Stored text requires valid Unicode without NUL. The server normalizes links, canonicalizes video embed URLs, drops extraneous parameters, and verifies every image and attachment belongs to this course. Images require image media. Plain and code block text allow 16000 characters, lists up to 100 items of ≤2000, and alt text ≤500. Code language matches `^[a-z0-9+#.-]{0,24}$` case-insensitively.
- The release accepts YouTube watch, shortened, shorts, live or embed links and Vimeo numeric video/player links. The generic embed input uses the same provider allowlist. Returned video blocks contain the canonical YouTube privacy-enhanced or Vimeo player URL. Video IDs must be unique within a translation and identical across translated block lists. Use the same ID for corresponding content and a fresh ID for a replacement video. Stage B loads the player on demand, consumes its time updates and sends integer percentages.
- Create the course with `coverId:null`, then upload and save the returned image ID as the cover. Upload base64 file contents without a data URL prefix, 1 byte to 4 MiB. The filename is 1–160 characters without control characters or path separators. The server checks the declared type and serves the bytes from `/api/courses/media/{id}`. Use that URL for images and attachments.

### Quizzes, progress and certificates

```ts
type Option = {id:UUID;label:TextCopy};
type Question = {id:UUID;prompt:TextCopy} & (
  | {type:'choice';options:Option[];correct:UUID}
  | {type:'multiple';options:Option[];correct:UUID[]}
  | {type:'boolean';correct:boolean}
  | {type:'short';accepted:string[]});
type QuizInput = {
  courseId:UUID;lessonId:UUID|null;titles:TextCopy;required:boolean;
  passMark:number;attemptLimit:number;questions:Question[];
};
type Answers = Record<UUID, string | boolean | UUID[]>;
```

A null lesson ID attaches a quiz to the course. Localized quiz labels and prompts require at least one language and use the same 1–200 character title limit. A quiz contains 1–100 uniquely identified questions. Choice questions have 2–20 distinct option IDs. Multiple-answer keys are nonempty sets of available option IDs. Short answers accept 1–50 alternative strings, each 1–500 characters. Pass mark and attempt limit are integers from 1 to 100.

Submit selected option UUIDs, arrays of option UUIDs, booleans, or short text by question UUID. Missing answers score zero. All questions have equal weight. Multiple-answer sets must match exactly. Short answers normalize Unicode, whitespace and case. The score is the whole percentage rounded down. Fetch the learner’s quiz list again after an attempt. A fresh submission gets a new request UUID; retrying a submission reuses its UUID. Changing the quiz version resets its available attempts and required pass, while preserving previous results. Deleting the quiz deletes its attempts.

Each library item includes the existing progress fields, course identity, localized title and description, `coverId`, nullable `lastStudiedAt` (latest visit to a published lesson), and a `next` object. Its `kind` is `lesson` for the most recently visited unfinished lesson or the first unfinished lesson in syllabus order. When all lessons are complete, `lessonQuiz` points to a lesson with an outstanding required quiz, including a revised quiz. Both lesson kinds carry the lesson’s `id` and localized `title`. `finalQuiz` opens the course assessment. `overview` opens the syllabus for review or for a course with no published lessons. Both library endpoints are private and return only the requesting learner’s state.

An empty progress body records a visit for resume and analytics. Text lessons use `complete:true`. A video lesson can auto-complete when every video reaches 90 percent and all required lesson quizzes pass. After passing a required lesson quiz, send `complete:true` to finish the lesson. Recorded watch percentages and completed lessons are monotonic. Explicit completion before meeting the video or quiz thresholds returns 409. Course percent counts completed published lessons; at 100 percent, a required course quiz may still keep `completed` false. At least one published lesson is required. Resume selects the most recently visited unfinished lesson, then the first unfinished lesson in syllabus order.

Completing the final requirement issues one certificate in the same transaction. Its record snapshots learner name, course title, school name, colour and request language. The PDF embeds the font, lays out mixed Hebrew and English in the learner’s direction and prints the public page address **`/{locale}/verify/{certificateId}`**. Stage B owns that page and calls the public verify endpoint. Only the holder can fetch the PDF. Archiving a course preserves issued certificates.

### Events and communications

```ts
type EventInput = {
  courseId: UUID|null; titles: TextCopy; url: string; startsAt: string;
  durationMinutes: number; intervalDays: number; occurrences: number; reminderMinutes: number;
};
```

Use a timezone-qualified ISO instant for `startsAt`, an HTTPS meeting URL, and at least one localized title. All numeric fields are integers. Duration is 1–1440 minutes, recurrence interval 1–365 days, occurrence count 1–52, and reminder lead 0–10080 minutes. One occurrence creates a one-off event. Recurrence uses UTC instants at fixed day intervals. Present those instants in the viewer’s time zone. Occurrence numbers are zero-based. The calendar file contains the start/end, stable UID, version and recurrence rule; editing or deleting the series invalidates old pending reminder jobs.

Public events appear to everyone, and their reminders go to registered accounts. Course events and reminders use the published course’s active enrolments. A reminder references the event ID. An access notification references the course ID, a certificate notification its certificate ID, and an announcement its supplied UUID. Supply a stable announcement UUID on retries. Omitting both target fields broadcasts to all accounts. Dismissed notices leave the list and unread count. Read notices remain in the list.

The jobs are `courses.event-reminder` with `{id:UUID,version:int,n:int}` and `courses.notification-email` with `{id:notificationUUID}`. All four notice types have English and Hebrew email subject, plain text and escaped HTML parts, with document language and direction. The learner’s explicit completion or grant language is preserved. The installation locale supplies the background default; the announcement locale selects the outgoing template. The in-app title is resolved in the requested language. The optional SMTP transport stores `not_configured` on the notification when unavailable. An email transport failure is retried by the worker.

There are no course-specific settings keys. Existing settings used here are `site.locale`, `site.name`, `site.brandColor` and `email.smtp`; the verification link uses the configured application origin. The accounts module's locale accessor is the integration point for background recipient preferences once its module is present.

### Errors

All error responses use `{error:{code:string,requestId:string}}`. The request ID is also sent in the `x-request-id` header. Localize visible messages in Stage B by code; show a generic error with the request ID for unknown codes.

| Status | Codes and meaning |
|---|---|
| 400 | `invalid_input` or `invalid_request` for malformed parameters, media type or body; `missing_default_translation`, `duplicate_node`, `video_ids_differ`, `invalid_asset`, `invalid_file`, `unknown_video`, `unknown_question`, `lesson_mismatch`, `invalid_range` |
| 401 / 403 | `unauthenticated` / `forbidden` for the admin role guard or `access_required` for course entitlement |
| 404 | `not_found` for a missing, hidden or another learner’s private resource |
| 409 | `stale_revision`, `stale_version`, `catalogue_changed`, `node_conflict`, `reference_conflict`, `order_history`, `certificate_history`, `completion_requirements` or `attempt_limit` |
| 413 | `payload_too_large` or `file_too_large` |
| 500 / 503 | `internal_error` / `schema_unavailable` |

### Billing, account grants and analytics

The public server exports `grantCourseAccess(tx,{userId,courseId,source,expiresAt?,locale?})`, `revokeCourseAccess(tx,{userId,courseId,source})` and `hasCourseAccess(userId,courseId,tx?)`. Here `tx` is a platform database transaction, `userId` is a Better Auth string ID, `courseId` is a UUID, and expiry is a Date or null. Use a stable source per purchase or invitation. Revoking one source preserves other valid sources. Effective access reads the spine’s enrolment row, including grants predating this module. The billing module owns pricing and its `CoursePurchaseSlot({courseId,locale})`, which the public course page shows.

`getCourseProgress(userId,courseId)` returns `Progress`. `getCourseProgressRows(courseId)` returns active learners’ `{userId,...Progress}` rows. `getLearningMetrics({from:Date,to:Date,courseId?:UUID})` returns first enrolments, distinct active learners and certificates issued in [from,to), as top-level `enrolments`, `activeLearners`, `completions`. Its `courses` rows add `courseId,title,enrolments,activeLearners,completions,cohortCompleted`. Its `lessons` rows contain `courseId,lessonId,title,sectionPosition,lessonPosition,reached,completed,cohortCompleted` in curriculum order. Cohort completion counts first enrolments or first lesson reaches in the period completed by its exclusive upper bound. An unfiltered active learner count deduplicates people across courses.

## Screens

All pages live in `web/` with thin routes in the `(courses)`, `(learning)` and `(public)` route groups, built only from `@platform/ui`.

| Path (after `/{locale}`) | Who | What |
|---|---|---|
| `` (home), `/courses`, `/courses/{slug}`, `/verify/{id}` | Everyone | Public home, searchable catalogue, course page with syllabus and the purchase slot, certificate verification. The same HTML for every visitor (`revalidate = 30`); personal state (account corner, access, progress) loads in the browser. |
| `/learn/{lessonId}` | Preview: everyone; otherwise access | Lesson player with outline, previous/next, YouTube/Vimeo progress, lesson quizzes and completion. |
| `/courses/{slug}/quiz` | Access | The course's own (final) quizzes. |
| `/dashboard`, `/my-courses`, `/certificates`, `/notifications` | Signed in | Signed-in home, resume where you left off, certificates with PDF download, notifications with read and dismiss. |
| `/events` | Everyone (course sessions for their learners) | Month calendar in the viewer's time zone with join links and calendar files. |
| `/admin/courses`, `/admin/courses/{id}`, `/admin/courses/{id}/lessons/{lessonId}` | Owner, admin | Course list with drag reorder, course editor (sections and lessons with drag reorder, details per language, cover, quizzes, publish), autosaving block editor with preview. |
| `/admin/events`, `/admin/announcements` | Owner, admin | Live-session series and announcements. |

**Purchase slot.** `CoursePage` takes `purchase?: ({courseId, slug, locale}) => ReactNode`. The billing module's `CoursePurchaseSlot` is passed in `apps/web/app/[locale]/(courses)/courses/[slug]/page.tsx`. It is shown only to people without access and must not read the session on the server, so the page stays cacheable.

**Video providers.** `web/content/video.ts` defines `VideoProvider` (`matches`, `playerUrl`, `subscribe`). YouTube and Vimeo report time through their documented iframe message APIs, without loading a third-party script; nothing is requested from the provider before the learner presses play. Add a protected-video provider as another entry.
