/** Pure metadata. The generator loads this before the database or app exists. */
export interface NavigationEntry {
  /** Route path without the locale prefix. */
  path: string;
  /** Translation key inside the module's messages. */
  label: string;
  /** A shorter label's key for the phone's bottom tabs, where about ten characters fit. */
  short?: string;
  /** Where the link appears: the public header (default), the public footer, the learner's places or the admin side navigation. */
  area?: 'public' | 'footer' | 'learner' | 'admin';
  /** A lucide icon name in kebab case, e.g. `book-open`. */
  icon?: string;
  /** Admin entries only: shown to owners and hidden from admins. */
  ownerOnly?: boolean;
  /**
   * Position within its area across all modules, lowest first (default 100); ties keep module
   * order. Admin places follow the owner's day: teaching (10s), people (20s), selling (30s),
   * reports (40s), then settings (90).
   */
  order?: number;
  /**
   * Shown only while this boolean field of a setting is on, e.g. the learner's affiliate place
   * only while the school runs its affiliate programme.
   */
  when?: { setting: string; field: string };
  /**
   * A same-origin API path answering `{ count: number }` for the signed-in person, shown as a
   * count on the link (the learner's notification bell). Pages announce a new count with
   * `announceCount`.
   */
  count?: string;
  /**
   * A same-origin API path, with `?locale=` added, answering the newest few entries for the
   * signed-in person as `{ unread, items: { id, kind, text, href, read, markRead?, createdAt }[] }`:
   * the bell's pop-up. Opening an unread item sends `PATCH {"action":"read"}` to its `markRead`
   * path. The entry's own path is the "see all" page.
   */
  latest?: string;
}
export interface CourseModule {
  id: string;
  navigation: ReadonlyArray<NavigationEntry>;
}
export function defineModule<const T extends CourseModule>(manifest: T): T {
  return manifest;
}
