import { revalidatePath } from 'next/cache';

/**
 * Public pages (home, catalogue, course pages) are cached for 30 s. A change an
 * administrator makes to what they show drops those copies at once. Outside a
 * Next.js request (tests, scripts) there is nothing cached to drop.
 */
export function refreshPublicPages() {
  try {
    revalidatePath('/[locale]', 'layout');
  } catch {
    // Not running inside Next.js.
  }
}
