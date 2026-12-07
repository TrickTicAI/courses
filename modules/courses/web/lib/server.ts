import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { HTTPException } from 'hono/http-exception';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { requireViewer as requireSignedIn } from '../../../../platform/frame';
import { getSetting } from '../../../../platform/settings';
import { bootstrap } from '../../../../platform/settings/bootstrap';
import { localeOf } from '../../../../platform/i18n';
import type { Locale } from '../../server/content';

export { viewer, type Viewer } from '../../../../platform/frame';

export async function pageLocale(params: Promise<{ locale: string }>): Promise<Locale> {
  const locale = localeOf((await params).locale);
  setRequestLocale(locale);
  return locale;
}

/** A personal page: visitors sign in first and come back here. */
export function requireViewer(locale: Locale, path: string) {
  return requireSignedIn(locale, path);
}

/** An administrative page: visitors sign in first; learners get a not-found page. */
export async function requireAdmin(locale: Locale, path: string) {
  const v = await requireSignedIn(locale, path);
  if (v.role !== 'owner' && v.role !== 'admin') notFound();
  return v;
}

export type Outcome<T> = { ok: true; value: T } | { ok: false; status: number; code: string };

/** Runs a module service and turns its HTTP rejections into a value a page can render. */
export async function attempt<T>(run: () => Promise<T>): Promise<Outcome<T>> {
  try {
    return { ok: true, value: await run() };
  } catch (error) {
    if (error instanceof HTTPException) return { ok: false, status: error.status, code: error.message };
    throw error;
  }
}

/** Like attempt, but a missing or hidden resource renders the not-found page. */
export async function found<T>(run: () => Promise<T>): Promise<T> {
  const outcome = await attempt(run);
  if (!outcome.ok) notFound();
  return outcome.value;
}

export async function school() {
  const [name, defaultLocale] = await Promise.all([getSetting('site.name'), getSetting('site.locale')]);
  return { name, defaultLocale };
}

/**
 * Title, description and sharing preview for a page. The sharing picture is the
 * course cover when there is one; the school name is the site name.
 */
export async function pageMetadata({
  locale,
  path,
  title,
  description,
  image,
  index = true,
}: {
  locale: Locale;
  path: string;
  title: string;
  description: string;
  image?: string | null;
  index?: boolean;
}): Promise<Metadata> {
  const { name } = await school();
  const origin = bootstrap().APP_URL;
  const url = new URL(`/${locale}${path}`, origin).toString();
  // The root layout's title template adds the school's name; sharing previews get it here.
  const full = title === name ? name : `${title} · ${name}`;
  const languages = await getSetting('settings.languages');
  const images = image ? [{ url: new URL(image, origin).toString() }] : undefined;
  return {
    title: title === name ? { absolute: name } : title,
    description,
    metadataBase: new URL(origin),
    alternates: {
      canonical: url,
      languages: Object.fromEntries(languages.map(lang => [lang, new URL('/' + lang + path, origin).href])),
    },
    openGraph: {
      title: full,
      description,
      url,
      siteName: name,
      locale: new Intl.Locale(locale).maximize().toString().replaceAll('-','_'),
      type: 'website',
      images,
    },
    twitter: { card: images ? 'summary_large_image' : 'summary', title: full, description, images: images?.map((i) => i.url) },
    robots: index ? undefined : { index: false, follow: false },
  };
}

/** Metadata for a page whose words come straight from the messages: `courses.meta.<key>`. */
export async function staticMetadata(
  params: Promise<{ locale: string }>,
  key: string,
  path: string,
  index = true,
): Promise<Metadata> {
  const locale = await pageLocale(params);
  const t = await getTranslations({ locale, namespace: 'courses.meta' });
  return pageMetadata({ locale, path, title: t(`${key}.title`), description: t(`${key}.description`), index });
}

export const mediaUrl = (id: string) => `/api/courses/media/${id}`;
