/**
 * The design system's 3D clay pictures (docs/design/assets.md). Each export is
 * the file's URL as the bundler resolves it, ready for <img src> or a
 * component's `art` prop. Use them where a page shows a number, an empty or
 * first-run state, an error, or a customer-facing hero; never in rows,
 * buttons other than the main one, titles or navigation.
 *
 * Each URL is written out literally: bundlers only copy assets they can see.
 */
export const art = {
  book: new URL('./book.webp', import.meta.url).href,
  video: new URL('./video.webp', import.meta.url).href,
  cap: new URL('./cap.webp', import.meta.url).href,
  certificate: new URL('./certificate.webp', import.meta.url).href,
  quiz: new URL('./quiz.webp', import.meta.url).href,
  payments: new URL('./payments.webp', import.meta.url).href,
  branding: new URL('./branding.webp', import.meta.url).href,
  email: new URL('./email.webp', import.meta.url).href,
  launch: new URL('./launch.webp', import.meta.url).href,
  search: new URL('./search.webp', import.meta.url).href,
  unplugged: new URL('./unplugged.webp', import.meta.url).href,
  lock: new URL('./lock.webp', import.meta.url).href,
  sprout: new URL('./sprout.webp', import.meta.url).href,
  globe: new URL('./globe.webp', import.meta.url).href,
  people: new URL('./people.webp', import.meta.url).href,
  ticket: new URL('./ticket.webp', import.meta.url).href,
  shield: new URL('./shield.webp', import.meta.url).href,
  legal: new URL('./legal.webp', import.meta.url).href,
  gear: new URL('./gear.webp', import.meta.url).href,
} as const;

export type ArtName = keyof typeof art;
