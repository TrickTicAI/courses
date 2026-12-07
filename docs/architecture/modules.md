# Add a module

Copy `modules/sample` and its thin page under `apps/web/app/[locale]/(sample)`. Use a unique lower-case module ID starting with a letter. Digits and hyphens are supported. Modules are folders in the web application source tree and share the root dependency catalog.

| File relative to `modules/<id>` | Contract |
| --- | --- |
| `module.ts` | Default-export `defineModule({id, navigation})`. Each navigation entry has a route path without its locale prefix and a translation key in the module, and optionally an `area` (`public` header, the default; `footer`; `learner` places; `admin` side navigation), an `icon` (a lucide name listed in `platform/frame/icons.tsx`), an `order` within its area, a `short` translation key for the phone's bottom tabs when the label is longer than about ten characters, `ownerOnly` for owner-only admin places, `when: {setting, field}` to show the place only while a boolean field of one of the module's own settings is on, and `count`, a same-origin `/api/...` path answering `{count}` for the signed-in person that the header shows on the link (pages announce a new count with `announceCount` from `platform/frame/count.ts`). Use an empty array for headless modules. Keep the manifest free of runtime services and side effects. |
| `server/router.ts` | Export `routes` built with `router().openapi(createRoute(...), handler)`. It mounts at `/api/<id>`. Chain the returned router to preserve RPC types. Validate parameters, query and body in the route declaration. |
| `server/admin.ts` | Optional. Export `adminRoutes` built the same way. It mounts under the central role guard at `/api/admin/<id>`. |
| `server/service.ts` | Put feature rules and transaction boundaries here. Use the shared database and enqueue jobs in the transaction. |
| `db/schema.ts` | Export module tables. Drizzle Kit discovers this file. Prefix new tables with a module-specific name. Reference spine tables for shared identities and content. |
| `jobs.ts` | Export `jobs`, an array of `job('<id>.<name>', zodSchema, async payload => …)`. An empty array is valid. |
| `settings.ts` | Export `settings`, an object whose keys start with `<id>.`. Each entry uses `setting(zodSchema, defaultValue, secret?)`. An empty object is valid. |
| `messages/en.json`, `messages/he.json` | Nested objects with identical keys and string leaves. The generator merges them under the module ID. |
| `web/`, `emails/` | Own feature views and localized email content. Pages have thin re-exports in their route group, e.g. `apps/web/app/[locale]/(catalog)/catalog/page.tsx`. Wrap a page in `AdminFrame` from `platform/frame/admin`, `LearnerFrame` from `platform/frame/learner` or `PublicFrame` from `platform/frame/public` (one file each, so a page ships only its own frame's client code); `platform/frame` exports `viewer`, `requireViewer` and `pageMetadata`. Client forms call the typed client through `call()` from `platform/http/browser` and translate `accounts.errors.<code>`. |
| `tests/` | Use `*.unit.test.ts` or `*.integration.test.ts`. Add localized browser journeys to `tests/browser/<id>.spec.ts`. |
| `index.ts` | Public exports for other modules. Lint checks static imports, re-exports, dynamic imports and require calls across boundaries. |

## Register and verify

1. Add the manifest, public router, jobs, settings, messages and public index. Add tables, administrative routes, emails and a service as needed.
2. Run `pnpm generate`. It validates IDs, navigation paths, page file presence and English/Hebrew key parity. Generated registries are ignored by Git. Run it again when adding or renaming files.
3. Use `api` from `platform/http/client` for typed calls and `getSetting('<id>.key')` in server code. The sample status route and page show the path end to end. Put privileged endpoints in the administrative router.
4. Rebase on main before generating a migration. Run `pnpm db:generate --name <module>_<change>`. Inspect and commit the new folder with the schema. Run `pnpm db:drift`. If an unmerged migration conflicts, discard only that branch's unpublished migration and regenerate against the integrated snapshot. Applied migrations are immutable.
5. Run the matching tests and open the feature PR. Validate discovers module tests and routes automatically.

## Ownership and conflicts

Import other modules through their public `index.ts`. Reference only spine tables in cross-module foreign keys. Each module owns its route group, translations, tables and jobs. The registries enforce namespaced settings and jobs. Navigation paths must be unique. The workspace already includes Stripe, SMTP, Tiptap, Recharts, pdf-lib and dnd-kit. Coordinate any further dependency changes before editing the lockfile.
