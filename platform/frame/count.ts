/**
 * Tell the header a place's count changed (the notifications page after marking some read), so
 * its link shows the new number without asking the server again. `api` is the place's `count`
 * path from its module's navigation entry.
 */
export function announceCount(api: string, count: number) {
  window.dispatchEvent(new CustomEvent<CountChange>(COUNT_EVENT, { detail: { api, count } }));
}

export const COUNT_EVENT = 'frame:count';
export type CountChange = { api: string; count: number };
