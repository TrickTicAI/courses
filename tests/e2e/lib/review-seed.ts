import { existsSync, mkdirSync, renameSync, readFileSync, writeFileSync } from 'node:fs';
import { request, test, type APIRequestContext } from '@playwright/test';
import { locale, type JourneyState } from './journey';

/**
 * A busier school for the owner design review only. The journey leaves one course, one learner
 * and one refunded order behind, which makes the owner screens look empty; this adds a season of
 * a small pottery studio through the app's own HTTP API, signed in as the owner (and, for free
 * enrolments and affiliate links, as a few of the new learners). Every part is best effort: a
 * part that fails is logged and the rest go on, so the screenshots never depend on it.
 *
 * Skipped on purpose: a scheduled broadcast (the school has no mail server, and sending refuses
 * without one) and anything that needs a real payment.
 */

const lang = locale === 'he' ? 'he' : 'en';
type Copy = { en: string; he: string };
const say = (copy: Copy) => copy[lang];
const day = 86_400_000;
const at = (days: number, hour = 18) => {
  const date = new Date(Date.now() + days * day);
  date.setUTCHours(hour, 0, 0, 0);
  return date.toISOString();
};
const password = 'studio-clay-2026';

interface LessonPlan { title: Copy; draft?: boolean }
interface CoursePlan {
  key: string;
  slug: string;
  status: 'published' | 'draft' | 'archived';
  /** Price per currency tier, or null for a free course. */
  price: [usd: string, ils: string] | null;
  title: Copy;
  description: Copy;
  sections: { title: Copy; lessons: LessonPlan[] }[];
  /** The cover fixture when it is not cover-<key>.webp. */
  cover?: string;
  /** The last lesson opens on a set date nine days from now. */
  opensLater?: boolean;
}

const coursePlans: CoursePlan[] = [
  {
    key: 'wheel', slug: 'wheel-throwing-mugs', status: 'published', price: ['89', '320'],
    title: { en: 'Wheel throwing: cylinders and mugs', he: 'עבודה על האובניים: גלילים וספלים' },
    description: {
      en: 'Pull even walls, trim a foot ring and attach a handle that holds. Six lessons from centred clay to a mug ready for its bisque firing.',
      he: 'מושכים דפנות אחידות, מגלפים טבעת בסיס ומחברים ידית יציבה. שישה שיעורים מגוש חימר ממורכז ועד ספל מוכן לשריפת ביסקוויט.',
    },
    sections: [
      { title: { en: 'Pulling walls', he: 'משיכת דפנות' }, lessons: [
        { title: { en: 'Coning and centring', he: 'חרוט ומירכוז' } },
        { title: { en: 'Opening the form', he: 'פתיחת הצורה' } },
        { title: { en: 'Three pulls to a cylinder', he: 'שלוש משיכות לגליל' } },
      ] },
      { title: { en: 'Finishing the mug', he: 'גימור הספל' }, lessons: [
        { title: { en: 'Trimming a foot ring', he: 'גילוף טבעת בסיס' } },
        { title: { en: 'Pulling a handle', he: 'משיכת ידית' } },
        { title: { en: 'Attaching without cracks', he: 'חיבור בלי סדקים' } },
      ] },
    ],
  },
  {
    key: 'glazes', slug: 'glazes-and-colour', status: 'published', price: ['140', '490'],
    title: { en: 'Glazes and colour', he: 'גלזורות וצבע' },
    description: {
      en: 'Mix test tiles, read a glaze recipe and layer colours with confidence before the glaze firing.',
      he: 'מכינים אריחי ניסוי, קוראים מתכון גלזורה ומשלבים שכבות צבע בביטחון לפני שריפת הגלזורה.',
    },
    sections: [
      { title: { en: 'Glaze basics', he: 'יסודות הגלזורה' }, lessons: [
        { title: { en: 'What a glaze is made of', he: 'ממה עשויה גלזורה' } },
        { title: { en: 'Dipping, pouring and brushing', he: 'טבילה, יציקה ומכחול' } },
      ] },
      { title: { en: 'Colour', he: 'צבע' }, lessons: [
        { title: { en: 'Oxides and stains', he: 'תחמוצות ופיגמנטים' } },
        { title: { en: 'Layering two glazes', he: 'שתי שכבות גלזורה' } },
        { title: { en: 'Reading your test tiles', he: 'קוראים את אריחי הניסוי' }, draft: true },
      ] },
    ],
  },
  {
    key: 'hand', slug: 'hand-building-basics', status: 'published', price: null,
    title: { en: 'Hand-building for beginners', he: 'בנייה בידיים למתחילים' },
    description: {
      en: 'Pinch pots, coils and slabs: make a small planter and a serving plate without a wheel.',
      he: 'כלי צביטה, חבלים ולוחות: מכינים אדנית קטנה וצלחת הגשה, בלי אובניים.',
    },
    sections: [
      { title: { en: 'Pinch and coil', he: 'צביטה וחבלים' }, lessons: [
        { title: { en: 'Your first pinch pot', he: 'כלי הצביטה הראשון' } },
        { title: { en: 'Building with coils', he: 'בונים בחבלים' } },
      ] },
      { title: { en: 'Slabs', he: 'לוחות' }, lessons: [
        { title: { en: 'Rolling an even slab', he: 'מרדדים לוח אחיד' } },
        { title: { en: 'A slab serving plate', he: 'צלחת הגשה מלוח' } },
      ] },
    ],
  },
  {
    key: 'raku', slug: 'raku-firing-weekend', status: 'draft', price: ['220', '790'],
    title: { en: 'Raku firing weekend', he: 'סוף שבוע של שריפת ראקו' },
    description: {
      en: 'Two days of fast firings in the studio yard: crackle glazes, smoke and copper flashes.',
      he: 'יומיים של שריפות מהירות בחצר הסטודיו: גלזורות מסודקות, עשן והבזקי נחושת.',
    },
    sections: [
      { title: { en: 'Preparing your pieces', he: 'מכינים את הכלים' }, lessons: [
        { title: { en: 'Choosing a raku clay', he: 'בוחרים חימר לראקו' } },
        { title: { en: 'Raku glazes', he: 'גלזורות ראקו' }, draft: true },
      ] },
      { title: { en: 'Firing day', he: 'יום השריפה' }, lessons: [
        { title: { en: 'Safety in the yard', he: 'בטיחות בחצר' }, draft: true },
        { title: { en: 'Reduction in sawdust', he: 'חיזור בנסורת' }, draft: true },
      ] },
    ],
  },
  {
    key: 'care', slug: 'studio-clay-care', status: 'archived', price: null,
    title: { en: 'Caring for clay in the studio', he: 'שומרים על החימר בסטודיו' },
    description: {
      en: 'Wedging, storing and reclaiming clay: last season’s short guide, kept for the learners who joined then.',
      he: 'לישה, אחסון ומחזור של חימר: המדריך הקצר מהעונה הקודמת, שנשמר עבור מי שהצטרפו אז.',
    },
    sections: [
      { title: { en: 'Clay care', he: 'טיפול בחימר' }, lessons: [
        { title: { en: 'Wedging by hand', he: 'לישה ביד' } },
        { title: { en: 'Reclaiming scraps', he: 'מחזור שאריות' } },
      ] },
    ],
  },
  {
    // Content in the other language and titles that mix both, as a real bilingual school writes
    // them: the screens must keep each title readable and lined up with the interface.
    key: 'mixed', slug: 'kintsugi-golden-repair', status: 'published', price: ['60', '220'], cover: 'pottery-cover.webp', opensLater: true,
    title: { en: 'Kintsugi: תיקון כלים בזהב', he: 'Kintsugi: golden repair for cracked bowls' },
    description: {
      en: 'קורס קצר בעברית על Kintsugi: מדביקים, ממלאים ומציירים קווי זהב על קערה סדוקה, בשלושה שיעורים.',
      he: 'A short course in English: glue, fill and paint gold lines on a cracked bowl with urushi or epoxy, in three lessons.',
    },
    sections: [
      { title: { en: 'מתחילים', he: 'Getting started' }, lessons: [
        { title: { en: 'ברוכים הבאים', he: 'Welcome to the studio' } },
        { title: { en: 'מרכוז החימר', he: 'Centring the clay' } },
        { title: { en: 'שריפה ראשונה: Raku בחצר', he: 'First firing: ראקו בחצר' } },
      ] },
    ],
  },
];

const lessonText: Copy = {
  en: 'A short demonstration at the studio wheel, then a practice exercise to try at your own table before the next lesson.',
  he: 'הדגמה קצרה ליד האובניים בסטודיו, ואחריה תרגיל שמנסים ליד שולחן העבודה לפני השיעור הבא.',
};

/** Ten learners; the first five sign in and enrol in the free course themselves. */
const learnerPlans: { en: string; he: string; email: Copy }[] = [
  { en: 'Avery Brooks', he: 'יעל אברהם', email: { en: 'avery.brooks', he: 'yael.avraham' } },
  { en: 'Jordan Kim', he: 'עומר חדד', email: { en: 'jordan.kim', he: 'omer.haddad' } },
  { en: 'Priya Shah', he: 'שירה כץ', email: { en: 'priya.shah', he: 'shira.katz' } },
  { en: 'Lucas Moreau', he: 'איתי ברק', email: { en: 'lucas.moreau', he: 'itai.barak' } },
  { en: 'Hannah Weiss', he: 'נועם שגיא', email: { en: 'hannah.weiss', he: 'noam.sagi' } },
  { en: 'Omar Haddad', he: 'מיכל דהן', email: { en: 'omar.haddad', he: 'michal.dahan' } },
  { en: 'Sofia Rossi', he: 'אורי פרץ', email: { en: 'sofia.rossi', he: 'uri.peretz' } },
  { en: 'Ethan Clarke', he: 'תמר אלון', email: { en: 'ethan.clarke', he: 'tamar.alon' } },
  { en: 'Leah Friedman', he: 'רוני גבאי', email: { en: 'leah.friedman', he: 'roni.gabay' } },
  { en: 'Marco Bianchi', he: 'הדס מור', email: { en: 'marco.bianchi', he: 'hadas.mor' } },
].map((p) => ({ ...p, email: { en: p.email.en + '@example.test', he: p.email.he + '@example.test' } }));
const staffPlans = [
  { role: 'admin' as const, name: { en: 'Ruth Ben-David', he: 'רות בן דוד' }, email: { en: 'ruth.bendavid@example.test', he: 'ruth.bendavid@example.test' } },
  { role: 'instructor' as const, name: { en: 'Eli Navon', he: 'אלי נבון' }, email: { en: 'eli.navon@example.test', he: 'eli.navon@example.test' } },
];

class Failed extends Error {}
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** One JSON call; waits out the app's per-address limits (429) for up to a minute. */
async function call<T = unknown>(
  ctx: APIRequestContext, method: 'GET' | 'POST' | 'PUT' | 'PATCH', url: string, data?: unknown,
): Promise<T> {
  const deadline = Date.now() + 60_000;
  for (;;) {
    const response = await ctx.fetch(url, { method, data });
    if (response.status() === 429 && Date.now() < deadline) {
      await wait(2500);
      continue;
    }
    const text = await response.text();
    if (!response.ok()) throw new Failed(`${method} ${url}: ${response.status()} ${text.slice(0, 300)}`);
    return (text ? JSON.parse(text) : undefined) as T;
  }
}

async function part(name: string, work: () => Promise<unknown>) {
  const started = Date.now();
  try {
    await work();
    console.log(`review seed: ${name} (${Date.now() - started} ms)`);
  } catch (error) {
    console.warn(`review seed: ${name} skipped: ${error instanceof Error ? error.message : String(error)}`);
  }
}
/** Keep going through a list when one item fails (an already existing coupon, say). */
async function each<T>(items: T[], work: (item: T) => Promise<unknown>) {
  const problems: string[] = [];
  for (const item of items) {
    try {
      await work(item);
    } catch (error) {
      problems.push(error instanceof Error ? error.message : String(error));
    }
  }
  if (problems.length) console.warn('review seed: ' + problems.join('\n  '));
}

interface Person { id?: string; name: string; email: string }

export async function seedReview(
  owner: APIRequestContext,
  state: JourneyState,
  baseURL = test.info().project.use.baseURL!,
) {
  const started = Date.now();
  const course: Record<string, string> = { journey: state.course.id };
  const learners: Person[] = learnerPlans.map((p) => ({ name: p[lang], email: p.email[lang] }));
  const signedIn: APIRequestContext[] = [];
  /** Learners' own sessions by email, for the parts that act as them. */
  const sessions = new Map<string, APIRequestContext>();
  let currency = 'USD';

  await part('courses', async () => {
    const billing = await call<{ defaultCurrency: string }>(owner, 'GET', '/api/admin/billing/courses');
    // The journey prices its course in shekels for the Hebrew school; price the rest the same way.
    currency = locale === 'he' ? 'ILS' : billing.defaultCurrency;
    await each(coursePlans, async (plan) => {
      const body = {
        slug: plan.slug,
        // An archived course is first published, the way a school retires one.
        status: plan.status === 'archived' ? 'published' : plan.status,
        defaultLocale: locale,
        coverId: null,
        translations: { [locale]: { title: say(plan.title), description: say(plan.description) } },
        sections: plan.sections.map((section) => ({
          id: crypto.randomUUID(),
          status: 'published',
          titles: { [locale]: say(section.title) },
          lessons: section.lessons.map((lesson, index) => ({
            id: crypto.randomUUID(),
            status: lesson.draft ? 'draft' : 'published',
            preview: index === 0,
            translations: { [locale]: { title: say(lesson.title), blocks: [{ type: 'paragraph', text: say(lessonText) }] } },
          })),
        })),
      };
      const saved = await call<{ id: string; revision: number }>(owner, 'POST', '/api/admin/courses', body);
      course[plan.key] = saved.id;
      const cover = plan.cover ?? `cover-${plan.key === 'glazes' ? 'glaze' : plan.key}.webp`;
      const upload = await call<{ id: string }>(owner, 'POST', '/api/admin/courses/media', {
        courseId: saved.id, name: cover, mimeType: 'image/webp',
        data: readFileSync(new URL('../fixtures/' + cover, import.meta.url), 'base64'),
      });
      await call(owner, 'PUT', '/api/admin/courses/' + saved.id, {
        ...body, coverId: upload.id, status: plan.status, revision: saved.revision,
      });
      const last = body.sections.at(-1)?.lessons.at(-1);
      if (plan.opensLater && last)
        await call(owner, 'POST', '/api/release-rules/save', {
          courseId: saved.id,
          rule: { target: 'lesson', targetId: last.id, opensAt: at(9, 9), afterDays: null, requiredLessons: [], requiredQuiz: null },
        });
      if (plan.price)
        await call(owner, 'PUT', `/api/admin/billing/courses/${saved.id}/price`, {
          amount: currency === 'ILS' ? plan.price[1] : plan.price[0], currency,
        });
    });
  });

  // Invitations carry the account's role; a learner invited to a course is enrolled on joining.
  const join = async (person: Person, role: 'learner' | 'admin' | 'instructor', courseId?: string) => {
    const invite = await call<{ code: string }>(owner, 'POST', '/api/admin/accounts/invitations', {
      role, email: person.email, locale, days: 14, ...(courseId ? { courseId } : {}),
    });
    const visitor = await request.newContext({ baseURL });
    try {
      await call(visitor, 'POST', '/api/accounts/register', {
        email: person.email, name: person.name, password, locale, code: invite.code,
      });
    } finally {
      await visitor.dispose();
    }
  };

  await part('learners', async () => {
    // Learners 6-9 were invited to the wheel course; the rest joined on their own invitation.
    await each(learners, (person) => join(person, 'learner', learners.indexOf(person) >= 6 ? course.wheel : undefined));
  });

  await part('team', async () => {
    const staff = staffPlans.map((p) => ({ role: p.role, name: p.name[lang], email: p.email[lang] }));
    await each(staff, (person) => join(person, person.role));
    // One more pending invitation, for a teacher who has not joined yet.
    await call(owner, 'POST', '/api/admin/accounts/invitations', {
      role: 'instructor', email: lang === 'he' ? 'dana.shamir@example.test' : 'dana.shaw@example.test', locale, days: 7,
    });
  });

  const people = new Map<string, string>();
  await part('people', async () => {
    const list = await call<{ items: { id: string; email: string }[] }>(owner, 'GET', '/api/admin/accounts/users?limit=100');
    for (const row of list.items) people.set(row.email, row.id);
    for (const person of learners) person.id = people.get(person.email);
  });

  await part('instructor', async () => {
    const userId = people.get(staffPlans[1]!.email[lang]);
    if (!userId) throw new Failed('the instructor has no account');
    await each([course.wheel, course.glazes].filter(Boolean), (courseId) =>
      call(owner, 'POST', '/api/admin/learning/instructor', { courseId, userId, assigned: true }));
  });

  await part('affiliate programme', () =>
    call(owner, 'PUT', '/api/admin/billing/selling', {
      taxMode: 'manual', taxBehavior: 'inclusive', rateBps: 0, sellerName: '', sellerAddress: '', sellerTaxId: '',
      recoveryEnabled: false, affiliateEnabled: true, affiliateDays: 30, commissionBps: 1000,
    }));

  await part('free enrolments and affiliates', async () => {
    if (!course.hand) throw new Failed('no free course');
    await each(learners.slice(0, 5), async (person) => {
      const learner = await request.newContext({ baseURL });
      signedIn.push(learner);
      await call(learner, 'POST', '/api/accounts/sign-in', { email: person.email, password, locale });
      sessions.set(person.email, learner);
      await call(learner, 'POST', '/api/billing/enrol', { courseId: course.hand, locale, requestKey: crypto.randomUUID() });
      if (signedIn.length <= 2) await call(learner, 'POST', '/api/billing/affiliates');
    });
  });

  await part('access grants', () =>
    each(
      [
        { who: 2, courseId: course.glazes, expiresAt: null },
        { who: 3, courseId: course.glazes, expiresAt: at(4) },
        { who: 7, courseId: course.glazes, expiresAt: at(60) },
        { who: 5, courseId: course.journey, expiresAt: at(30) },
      ],
      ({ who, courseId, expiresAt }) =>
        call(owner, 'POST', '/api/admin/billing/access/grant', { courseId, email: learners[who]!.email, locale, expiresAt }),
    ));

  await part('teaching activity', () => seedTeaching(owner, state, learners, sessions, signedIn, baseURL));

  await part('learner import', () => {
    const fresh = lang === 'he' ? ['liat.shani', 'gil.ronen', 'adi.levin'] : ['nina.park', 'sam.taylor', 'ben.adler'];
    const csv = ['email,course',
      `${fresh[0]}@example.test,hand-building-basics`,
      `${fresh[1]}@example.test,glazes-and-colour`,
      `${fresh[2]}@example.test,wheel-throwing-mugs`,
      `${learners[8]!.email},hand-building-basics`].join('\n');
    return call(owner, 'POST', '/api/admin/import-export/learners', { csv, locale, delivery: 'link', dryRun: false });
  });

  await part('coupons', () =>
    each(
      [
        { code: 'SPRING15', kind: 'percent', percent: 15 },
        { code: 'MUGS10', kind: 'fixed', amount: currency === 'ILS' ? '40' : '10', currency, courseId: course.wheel },
        { code: 'FRIENDS20', kind: 'percent', percent: 20, maxUses: 25 },
        { code: 'SUMMERCLAY', kind: 'percent', percent: 25, startsAt: at(20), endsAt: at(50) },
        { code: 'OPENDAY30', kind: 'percent', percent: 30, startsAt: at(-60), endsAt: at(-10) },
        { code: 'GLAZE5', kind: 'fixed', amount: currency === 'ILS' ? '20' : '5', currency, courseId: course.glazes, endsAt: at(9) },
      ].map((coupon) => Object.fromEntries(Object.entries(coupon).filter(([, value]) => value !== undefined))),
      (coupon) => call(owner, 'POST', '/api/admin/coupons', coupon),
    ));

  await part('offers', () =>
    each(
      [
        {
          title: say({ en: 'Studio starter bundle', he: 'חבילת פתיחה לסטודיו' }), kind: 'bundle',
          amount: currency === 'ILS' ? '690' : '199', currency, courseIds: [course.journey, course.wheel, course.glazes].filter(Boolean),
        },
        {
          title: say({ en: 'Open studio membership', he: 'מנוי לסטודיו הפתוח' }), kind: 'membership',
          amount: currency === 'ILS' ? '120' : '35', currency, courseIds: [], allCourses: true, interval: 'month',
        },
      ],
      (offer) => call(owner, 'POST', '/api/admin/billing/offers', offer),
    ));

  await part('live sessions', () =>
    each(
      [
        { courseId: course.wheel ?? null, days: 3, weeks: 4, title: { en: 'Open studio: questions on centring', he: 'סטודיו פתוח: שאלות על מירכוז' } },
        { courseId: course.glazes ?? null, days: 10, weeks: 1, title: { en: 'Glaze mixing, live demonstration', he: 'ערבוב גלזורות בהדגמה חיה' } },
        { courseId: null, days: -7, weeks: 1, title: { en: 'Unloading the kiln together', he: 'פורקים את התנור יחד' } },
        { courseId: course.hand ?? null, days: -21, weeks: 2, title: { en: 'Hand-building circle', he: 'מפגש בנייה בידיים' } },
      ],
      (event) =>
        call(owner, 'POST', '/api/admin/courses/events', {
          courseId: event.courseId, titles: { [locale]: say(event.title) },
          url: 'https://meet.example.com/clay-studio-' + (event.days + 30),
          startsAt: at(event.days), durationMinutes: 60, intervalDays: 7, occurrences: event.weeks, reminderMinutes: 60,
        }),
    ));

  await part('announcements', () =>
    each(
      [
        { title: { en: 'The studio is closed on Friday for kiln maintenance', he: 'הסטודיו סגור ביום שישי לתחזוקת התנור' } },
        { courseId: course.hand, title: { en: 'New lesson: a slab serving plate', he: 'שיעור חדש: צלחת הגשה מלוח' } },
        { courseId: course.wheel, title: { en: 'Bring an apron and a towel to Thursday’s live session', he: 'מביאים סינר ומגבת למפגש החי ביום חמישי' } },
      ],
      ({ courseId, title }) =>
        call(owner, 'POST', `/api/admin/courses/announcements?locale=${locale}`, {
          id: crypto.randomUUID(), titles: { [locale]: say(title) }, ...(courseId ? { courseId } : {}),
        }),
    ));

  await part('groups', async () => {
    const names = [say({ en: 'Tuesday evening class', he: 'קבוצת שלישי בערב' }), say({ en: 'Teen workshop', he: 'סדנת נוער' })];
    // The groups screen is the only place that names a group's id (its links select one), so
    // each new group is the id that appears after creating it.
    const listed = async () => {
      const page = await owner.get(`/${locale}/admin/groups`);
      return new Set([...(await page.text()).matchAll(/group=([0-9a-f-]{36})/g)].map((m) => m[1]!));
    };
    const created: string[] = [];
    for (const name of names) {
      const before = await listed();
      await call(owner, 'POST', '/api/admin/groups/create', { name });
      const id = [...(await listed())].find((candidate) => !before.has(candidate));
      if (!id) throw new Failed('the groups screen does not list ' + name);
      created.push(id);
    }
    const [tuesday, teens] = created as [string, string];
    const members = [[tuesday, [0, 1, 2, 5]], [teens, [6, 8, 9]]] as const;
    await each(members.flatMap(([groupId, who]) => who.map((i) => ({ groupId, userId: learners[i]!.id }))), ({ groupId, userId }) =>
      userId ? call(owner, 'POST', '/api/admin/groups/member', { groupId, userId, add: true }) : Promise.reject(new Failed('no learner id')));
    if (course.wheel)
      await call(owner, 'POST', '/api/admin/groups/grant', { groupId: tuesday, courseId: course.wheel, startsAt: null, add: true });
  });

  await part('recipient group', () =>
    call(owner, 'PUT', '/api/admin/broadcasts/groups', {
      name: say({ en: 'Glaze course waiting list', he: 'רשימת המתנה לקורס הגלזורות' }),
      emails: [0, 2, 3, 7].map((i) => learners[i]!.email),
    }));

  await part('site page', () =>
    call(owner, 'PUT', '/api/admin/pages/draft', {
      slug: 'visit-the-studio', locale, revision: 0, publish: true,
      document: {
        title: say({ en: 'Visit the studio', he: 'ביקור בסטודיו' }),
        searchTitle: '',
        description: say({ en: 'Opening hours, what to bring and how to find the studio.', he: 'שעות פתיחה, מה להביא ואיך מגיעים לסטודיו.' }),
        sections: [
          ['hero', { en: 'Come and see the wheels turn', he: 'בואו לראות את האובניים בפעולה' }, { en: 'The studio is open for visits on Sunday and Wednesday afternoons. Drop in, meet the teachers and touch some clay.', he: 'הסטודיו פתוח לביקורים בימי ראשון ורביעי אחר הצהריים. קופצים, פוגשים את המורים ומרגישים את החימר.' }],
          ['text', { en: 'What to bring', he: 'מה להביא' }, { en: 'Clothes that can get muddy and short fingernails. Aprons, tools and clay are waiting at your wheel.', he: 'בגדים שלא חבל ללכלך וציפורניים קצרות. סינרים, כלים וחימר מחכים ליד האובניים.' }],
          ['faq', { en: 'Do I need any experience?', he: 'צריך ניסיון קודם?' }, { en: 'No. Most learners start with the free hand-building course.', he: 'לא. רוב התלמידים מתחילים בקורס הבנייה בידיים, שהוא חינמי.' }],
          ['faq', { en: 'Is the studio accessible?', he: 'האם הסטודיו נגיש?' }, { en: 'Yes, there is step-free access and an adjustable worktable.', he: 'כן, יש כניסה ללא מדרגות ושולחן עבודה מתכוונן.' }],
          ['quote', { en: 'Hannah, Tuesday evening class', he: 'נועם, קבוצת שלישי בערב' }, { en: 'I came for one visit and left with a wobbly bowl and a new hobby.', he: 'באתי לביקור אחד ויצאתי עם קערה עקומה ותחביב חדש.' }],
          ['cta', { en: 'Ready to start?', he: 'מוכנים להתחיל?' }, { en: 'Browse the courses and join the next class.', he: 'עוברים על הקורסים ומצטרפים לשיעור הבא.' }],
        ].map(([kind, heading, text]) => ({
          id: crypto.randomUUID(), kind, heading: say(heading as Copy), text: say(text as Copy),
          label: kind === 'cta' ? say({ en: 'See the courses', he: 'לקורסים' }) : '',
          url: kind === 'cta' ? `/${locale}/courses` : '',
        })),
      },
    }));

  await part('access tokens', () =>
    each(
      [
        { name: say({ en: 'Spreadsheet sync', he: 'סנכרון לגיליון' }), permissions: ['read', 'people'], expiresAt: at(90) },
        { name: say({ en: 'Bookkeeping export', he: 'ייצוא להנהלת חשבונות' }), permissions: ['read', 'selling'], expiresAt: null },
      ],
      (token) => call(owner, 'POST', '/api/admin/access-tokens', token),
    ));

  await part('webhook', () =>
    call(owner, 'POST', '/api/admin/webhooks', {
      url: 'https://hooks.example.com/clay-studio/orders',
      events: ['order.paid', 'order.refunded', 'enrolment.granted'],
    }));

  await Promise.all(signedIn.map((ctx) => ctx.dispose()));
  console.log(`review seed: done in ${Date.now() - started} ms`);
}

/**
 * Teaching activity in the journey's course, for the owner's teaching screens: six learners
 * enrolled, lesson progress (most finished lesson 1, two finished lesson 2, one is halfway
 * through it), an assignment on lesson 2 with two submissions waiting for a review and one
 * passed with feedback and a score, then two release rules. The rules come last: lesson 2 only
 * opens three days after enrolling, so the learners could not have worked on it otherwise.
 */
export async function seedTeaching(
  owner: APIRequestContext,
  state: JourneyState,
  learners: Person[],
  sessions: Map<string, APIRequestContext>,
  signedIn: APIRequestContext[],
  baseURL: string,
) {
  const courseId = state.course.id;
  const outline = await call<{ sections: { lessons: { id: string; status: string }[] }[] }>(
    owner, 'GET', '/api/admin/courses/' + courseId);
  const lessonIds = outline.sections.flatMap((s) => s.lessons.filter((l) => l.status === 'published').map((l) => l.id));
  const [first, second, third] = lessonIds;
  if (!first || !second) throw new Failed('the journey course has fewer than two lessons');

  // Enrolled through the owner's manual access grant (the course is paid); learner 5 already has one.
  const enrolled = [0, 1, 2, 3, 4, 6].map((i) => learners[i]!);
  await each(enrolled, (person) =>
    call(owner, 'POST', '/api/admin/billing/access/grant', { courseId, email: person.email, locale, expiresAt: null }));

  const as = async (person: Person) => {
    const known = sessions.get(person.email);
    if (known) return known;
    const learner = await request.newContext({ baseURL });
    signedIn.push(learner);
    await call(learner, 'POST', '/api/accounts/sign-in', { email: person.email, password, locale });
    sessions.set(person.email, learner);
    return learner;
  };
  const progress = (person: Person, lessonId: string, complete: boolean) =>
    as(person).then((learner) =>
      call(learner, 'POST', `/api/courses/lessons/${lessonId}/progress?locale=${locale}`, complete ? { complete: true } : {}));
  const [avery, jordan, priya, lucas] = learners as [Person, Person, Person, Person];
  await each([avery, jordan, priya, lucas, learners[5]!], (person) => progress(person, first, true));
  await each([avery, jordan], (person) => progress(person, second, true));
  await progress(priya, second, false).catch((error) => console.warn('review seed: ' + String(error)));

  await call(owner, 'POST', '/api/assignments/task', {
    lessonId: second,
    task: {
      prompt: say({
        en: 'Centre one kilo of clay and send a photo of the cone.',
        he: 'ממרכזים קילו חימר ושולחים תמונה של החרוט.',
      }),
      required: true,
    },
  });
  const hand = (person: Person, body: Copy) =>
    as(person).then((learner) =>
      call(learner, 'POST', '/api/assignments/submit', {
        lessonId: second, submission: { body: say(body), link: null, files: [] },
      }));
  await each(
    [
      { person: lucas, body: { en: 'Centred and opened, photo of the cone attached.', he: 'מירכזתי ופתחתי, התמונה של החרוט מצורפת.' } },
      { person: avery, body: { en: 'Here is my centred clay, the cone went up and down three times.', he: 'הנה החימר הממורכז שלי, החרוט עלה וירד שלוש פעמים.' } },
      { person: jordan, body: { en: 'Second try: steadier this time, photo attached.', he: 'ניסיון שני: הפעם יציב יותר, התמונה מצורפת.' } },
    ],
    ({ person, body }) => hand(person, body),
  );

  // Only the teaching screen names a submission's id: its review queue lists each one with the
  // learner's name, so Lucas's is the id that sits next to his name.
  const page = await (await owner.get(`/${locale}/admin/teaching/${courseId}?tab=queue`)).text();
  const flat = page.replace(/\\"/g, '"');
  const id = new RegExp(`"id":"([0-9a-f-]{36})"[^{}]*?"name":"${lucas.name}"`).exec(flat)?.[1];
  if (!id) throw new Failed(`the teaching queue does not list ${lucas.name}'s submission`);
  await call(owner, 'POST', '/api/assignments/assess', {
    id,
    assessment: {
      passed: true, score: 92,
      feedback: say({ en: 'Lovely even walls, well centred.', he: 'דפנות אחידות ויפות, מירכוז מצוין.' }),
    },
  });

  await call(owner, 'POST', '/api/release-rules/save', {
    courseId,
    rule: { target: 'lesson', targetId: second, opensAt: null, afterDays: 3, requiredLessons: [first], requiredQuiz: null },
  });
  if (third)
    await call(owner, 'POST', '/api/release-rules/save', {
      courseId,
      rule: { target: 'lesson', targetId: third, opensAt: at(9, 9), afterDays: null, requiredLessons: [], requiredQuiz: null },
    });
}

const output = process.env.E2E_OUTPUT ?? 'test-results/e2e';

/**
 * Runs `seed` once per school although every review worker calls it: the first worker to make
 * the lock directory seeds and then writes the marker; the others wait for the marker.
 */
export async function once(seed: () => Promise<void>, name = 'review-seed') {
  const marker = `${output}/${name}.done`;
  if (existsSync(marker)) return;
  mkdirSync(output, { recursive: true });
  let mine = false;
  try {
    mkdirSync(`${output}/${name}.lock`);
    mine = true;
  } catch {
    // Another worker is seeding.
  }
  if (mine) {
    try {
      await seed();
    } finally {
      writeFileSync(marker + '.tmp', new Date().toISOString());
      renameSync(marker + '.tmp', marker);
    }
    return;
  }
  const deadline = Date.now() + 150_000;
  while (!existsSync(marker) && Date.now() < deadline) await wait(500);
  if (!existsSync(marker)) console.warn('review seed: gave up waiting for another worker to seed');
}
