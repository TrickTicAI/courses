import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { expect, type APIRequestContext, type Browser, type BrowserContext } from '@playwright/test';
import type { Curriculum } from '../../../modules/courses';
import type { PageDocument } from '../../../modules/pages/model';
import { journeyState, locale, sessionFile, texts, type JourneyState } from './journey';

/**
 * Every page the app serves, found from apps/web/app/[locale]/**\/page.tsx, so a page added by a
 * later change is checked without editing these suites. Dynamic segments are filled from what
 * the journey created; a segment nobody knows yet fails loudly with what to add below.
 */
export type Audience = 'visitor' | 'learner' | 'owner';
export interface Screen {
  /** Route pattern without the locale, e.g. /courses/[slug]. */
  route: string;
  audience: Audience;
}

const appDir = path.resolve(import.meta.dirname, '../../../apps/web/app/[locale]');

function routes(dir = appDir, prefix = ''): string[] {
  const found: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (!statSync(full).isDirectory()) {
      if (name === 'page.tsx') found.push(prefix || '/');
      continue;
    }
    // Route groups such as (courses) do not appear in the address. The sample module's page is a
    // developer template that installed schools never serve (it answers 404 outside development).
    if (name === '(sample)') continue;
    found.push(...routes(full, /^\(.*\)$/.test(name) ? prefix : prefix + '/' + name));
  }
  return found.sort();
}

/** Who opens each page: staff pages need the owner, personal pages the learner. */
function audience(route: string): Audience {
  if (route.startsWith('/admin')) return 'owner';
  if (
    /^\/(dashboard|my-courses|certificates|notifications|profile|personal-data|memberships|affiliates|checkout|learn)(\/|$)/.test(
      route,
    ) ||
    route.endsWith('/quiz')
  )
    return 'learner';
  return 'visitor';
}

export interface Fixtures {
  pageSlug: string;
  lessonId: string;
}

const guideCopy = {
  en: {
    title: 'Throw your first bowl', intro: 'A guide to the pottery wheel',
    text: 'Learn to centre the clay, pull up the walls and shape the rim of a bowl ready for its first firing.',
    picture: 'A terracotta bowl on a banding wheel, beside a lump of clay and a wooden rib.',
    courses: 'Your first session', materials: 'Set a sponge, a wooden rib and a small dish of water beside the wheel.',
  },
  he: {
    title: 'קערה ראשונה על האובניים', intro: 'מדריך לקדרות למתחילים',
    text: 'לומדים למרכז את החימר, להגביה את הדפנות ולעצב את שפת הקערה לקראת השריפה הראשונה.',
    picture: 'קערת חימר אדמדם על משטח מסתובב, ולצדה גוש חימר וכלי עץ לעיצוב.',
    courses: 'המפגש הראשון', materials: 'לפני שמתחילים, מניחים ליד האובניים ספוג, כלי עץ לעיצוב וצלוחית מים.',
  },
  ar: {
    title: 'اصنع وعاءك الأول على الدولاب', intro: 'دليل المبتدئين إلى صناعة الفخار',
    text: 'تعلّم كيف توسّط الطين وترفع جدران الوعاء وتشكّل حافته استعدادًا للحرق الأول.',
    picture: 'وعاء فخاري على قرص دوّار وبجانبه كتلة طين وأداة تشكيل خشبية.',
    courses: 'جلستك الأولى', materials: 'ضع إسفنجة وأداة تشكيل خشبية وطبق ماء صغير بجانب الدولاب قبل البدء.',
  },
};

function studioGuide(courseSlug: string, imageUrl?: string): PageDocument {
  const copy = guideCopy[locale];
  const section = (kind: PageDocument['sections'][number]['kind'], heading: string, text = '', label = '', url = '') =>
    ({ id: crypto.randomUUID(), kind, heading, text, label, url });
  return {
    title: copy.title, description: copy.text, searchTitle: '',
    sections: [
      section('hero', copy.intro, copy.text, texts.courses.home.viewCourse, `/${locale}/courses/${courseSlug}`),
      ...(imageUrl ? [section('image', '', '', copy.picture, imageUrl)] : []),
      section('courses', copy.courses, copy.materials),
    ],
  };
}

const legalSamples = {
  en: {
    terms: ['Sample studio terms', 'This example describes a first visit to a pottery class. A real school can use this space to introduce its own arrangements.', 'Before a class', 'Look at the materials list for your first lesson.', 'Set aside a spot to practise shaping the clay.'],
    privacy: ['Sample privacy notice', 'This example follows a fictional learner through the studio. The school can use headings and lists to explain how its own records work.', 'Example learner record', 'A display name on a practice profile.', 'A bookmark for the next pottery lesson.'],
    accessibility: ['Sample accessibility statement', 'This example describes a visit to a fictional studio. A school can use this space to help learners plan a visit or ask about a lesson.', 'Planning a studio visit', 'Find the entrance on the studio map.', 'Ask the teacher about the height of a worktable.'],
  },
  he: {
    terms: ['דוגמה לתנאי הסטודיו', 'הטקסט לדוגמה מתאר ביקור ראשון בשיעור קדרות. בית הספר יכול להשתמש במקום הזה כדי לספר כיצד מתנהלים השיעורים שלו.', 'לפני השיעור', 'עיינו ברשימת החומרים לשיעור הראשון.', 'הכינו מקום לתרגול בעבודה עם חימר.'],
    privacy: ['דוגמה להודעת פרטיות', 'הדוגמה מתארת תלמידה דמיונית בסטודיו. בית הספר יכול להיעזר בכותרות וברשימות כדי להסביר אילו פרטים הוא שומר.', 'דוגמה לכרטיס תלמידה', 'שם תצוגה בפרופיל לתרגול.', 'סימנייה לשיעור הקדרות הבא.'],
    accessibility: ['דוגמה להצהרת נגישות', 'הדוגמה מתארת ביקור בסטודיו דמיוני. בית הספר יכול להיעזר בעמוד הזה כדי לסייע לתלמידים לתכנן ביקור או לברר פרטים על שיעור.', 'מתכוננים לביקור בסטודיו', 'אתרו את הכניסה במפת הסטודיו.', 'אפשר לשאול את המורה על גובה שולחן העבודה.'],
  },
} as const;

export async function publishLegalSamples(owner: APIRequestContext) {
  for (const language of ['en', 'he'] as const) {
    for (const page of ['terms', 'privacy', 'accessibility'] as const) {
      const [title, intro, heading, first, second] = legalSamples[language][page];
      const block = (type: 'heading' | 'paragraph' | 'bullet', text: string) => ({ type, spans: [{ text }] });
      const value = [block('heading', title), block('paragraph', intro), block('heading', heading), block('bullet', first), block('bullet', second)];
      const response = await owner.patch('/api/admin/settings', { data: { section: 'legal', page, locale: language, value } });
      expect(response.ok(), await response.text()).toBe(true);
    }
  }
}

async function workshop(owner: APIRequestContext, courseId: string) {
  const response = await owner.get('/api/admin/courses/' + courseId);
  expect(response.ok(), await response.text()).toBe(true);
  const course: Curriculum = await response.json();
  const lesson = course.sections[0]!.lessons[0]!;
  const blocks = lesson.translations[course.defaultLocale]!.blocks!;
  const image = blocks.find((block) => block.type === 'image');
  return { course, lesson, blocks, image };
}

async function uploadStudioImage(owner: APIRequestContext, courseId: string, name: string): Promise<string> {
  const upload = await owner.post('/api/admin/courses/media', { data: {
    courseId, name, mimeType: 'image/webp',
    data: readFileSync(new URL('../fixtures/' + name, import.meta.url), 'base64'),
  } });
  expect(upload.ok(), await upload.text()).toBe(true);
  return (await upload.json()).id;
}

/** The serial journey publishes both images before the review and accessibility workers read them. */
export async function publishStudioIllustration(owner: APIRequestContext, courseId: string) {
  const { course, lesson, blocks, image } = await workshop(owner, courseId);
  if (course.coverId && image && lesson.preview) return;
  course.coverId ??= await uploadStudioImage(owner, courseId, 'pottery-cover.webp');
  if (!image) {
    const assetId = await uploadStudioImage(owner, courseId, 'pottery-workshop.webp');
    blocks.push({ type: 'image', assetId, alt: guideCopy[locale].picture });
  }
  lesson.preview = true;
  const saved = await owner.put('/api/admin/courses/' + courseId, { data: course });
  expect(saved.ok(), await saved.text()).toBe(true);
}

export async function fixtures(owner: APIRequestContext, state: JourneyState): Promise<Fixtures> {
  const { lesson, image } = await workshop(owner, state.course.id);
  const pageSlug = 'studio-guide';
  const published = await owner.put('/api/admin/pages/draft', { data: {
    slug: pageSlug, locale, revision: 0, publish: true,
    document: studioGuide(state.course.slug, lesson.preview && image ? '/api/courses/media/' + image.assetId : undefined),
  } });
  // Accessibility workers can arrive together, or after the page has already been published.
  if (published.status() === 409) expect((await owner.get('/' + locale + '/p/' + pageSlug)).ok()).toBe(true);
  else expect(published.ok(), await published.text()).toBe(true);
  return { pageSlug, lessonId: lesson.id };
}

/** Every page, known when the tests are collected (before the journey has run). */
export const screens: Screen[] = routes().map((route) => ({ route, audience: audience(route) }));

/** The page's address with the journey's course, lesson, order and certificate filled in. */
export function address(route: string, state: JourneyState, data: Fixtures) {
  const values: Record<string, string> = {
    '[slug]': route === '/p/[slug]' ? data.pageSlug : state.course.slug,
    '[id]': state.course.id,
    '[lessonId]': data.lessonId,
    '[orderId]': state.orderId,
    // Recovery intentionally presents the same unsubscribe form for every opaque token.
    '[token]': 'd0ec9053-15fd-491c-abf7-5106208b42f6',
    // The localized "page not found" catch-all: any address no page claims.
    '[...rest]': 'no-such-page',
  };
  // A certificate's public page: the journey's certificate.
  let concrete = route === '/verify/[id]' ? state.certificateUrl.replace(/^\/(en|he)/, '') : route;
  concrete = concrete.replace(/\[[^\]]+\]/g, (segment) => {
    const value = values[segment];
    if (!value) throw new Error(`No test value for ${segment} in ${route}: add one in tests/e2e/lib/screens.ts`);
    return value;
  });
  return '/' + locale + (concrete === '/' ? '' : concrete);
}

/** A browser context as the journey left this person: signed in, or a visitor. */
async function as(browser: Browser, who: 'owner' | 'learner' | null) {
  return browser.newContext({ locale, storageState: who ? sessionFile(who) : undefined });
}

/** The three people every suite needs, with the learner given access again after the refund. */
export async function people(browser: Browser) {
  const state = journeyState();
  const contexts: Record<Audience, BrowserContext> = {
    visitor: await as(browser, null),
    learner: await as(browser, 'learner'),
    owner: await as(browser, 'owner'),
  };
  if (locale === 'ar') {
    const owner = contexts.owner.request;
    const { region } = await (await owner.get('/api/admin/settings')).json();
    if (!region.languages.includes(locale)) {
      const update = await owner.patch('/api/admin/settings', { data: { section: 'region', value: {
        ...region, languages: [...region.languages, locale],
      } } });
      expect(update.ok(), await update.text()).toBe(true);
    }
  }
  const granted = await contexts.owner.request.post('/api/admin/billing/access/grant', {
    data: { courseId: state.course.id, email: state.learner.email, locale },
  });
  expect(granted.ok(), await granted.text()).toBe(true);
  const data = await fixtures(contexts.owner.request, state);
  return { state, contexts, data, at: (route: string) => address(route, state, data) };
}
