import type { CourseInput, Locale } from '../server/content';

/** Resolve title and body independently. An explicitly empty body is a translation. */
export function lessonText(
  copy: CourseInput['sections'][number]['lessons'][number]['translations'],
  lang: Locale,
  base: Locale,
) {
  const titleLocale = copy[lang]?.title === undefined ? base : lang;
  const blocksLocale = copy[lang]?.blocks === undefined ? base : lang;
  return {
    title: copy[titleLocale]!.title!,
    blocks: copy[blocksLocale]!.blocks!,
    titleLocale,
    blocksLocale,
  };
}
