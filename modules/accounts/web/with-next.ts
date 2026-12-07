/** Carry the page the visitor came from (a course they want to buy) across sign-in and sign-up. */
export function withNext(path: string, locale: string, next: string) {
  return next === '/' + locale ? path : path + '?next=' + encodeURIComponent(next);
}
