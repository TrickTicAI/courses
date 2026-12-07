# Accounts API

Use the app origin and Better Auth's same-origin session cookie. The generated OpenAPI document at `/api/openapi.json` describes all module operations. Import `api` from `platform/http/client`. For example:

```ts
const client = api(window.location.origin).api;
await client.accounts['sign-in'].$post({ json: { email, password, locale: 'he' } });
await client.accounts.profile.$get();
await client.admin.accounts.users[':id'].$patch({ param: { id }, json: { banned: true } });
```

## Shared types and errors

- Bodies use `Content-Type: application/json`. Authenticated browser calls use same-origin cookies. The browser receives any session changes via `Set-Cookie`; it never needs to parse or persist session tokens.
- `locale` is `en | he`. `email` is a valid address, normalized to lowercase, maximum 254 characters. `name` is trimmed, 1–120 characters. New passwords are 8–128 characters. Existing passwords are 1–128. Codes and reset tokens are opaque, 1–256 characters. `role` is `owner | admin | learner`; `theme` is `system | light | dark`.
- `User` is `{id:string,name:string,email:string,emailVerified:boolean,role,banned:boolean}`. `Profile` adds `{locale,theme}`. User ids are opaque strings of 1–128 characters. Invitation and course ids are UUIDs.
- `Page` query takes optional `limit` (integer 1–100, default 30) and `offset` (integer 0–1,000,000, default 0). `search` is a trimmed, case-insensitive literal substring of name or email, maximum 120 characters. No route accepts query or path fields beyond those shown.
- Every feature failure is `{error:{code:string,requestId:string}}`. Match HTTP status and code; translate `accounts.errors.<code>`. Show the request ID for support. Common failures are 400 invalid_input or invalid_request, 401 unauthenticated, 403 forbidden (includes cross-origin writes), 429 rate_limited, 500 internal_error, and 503 schema_unavailable. An upstream authentication refusal without a more specific mapping uses 400 auth_failed. Every response has `x-request-id` and uses `Cache-Control: no-store`.
- Returned dates are UTC ISO 8601 strings. The success shorthand `OK` below means HTTP 200 `{ok:true}`. Empty POST bodies shown as `{}` require a JSON object.

## Registration and session

| Method and path                                  | Access                              | JSON input                             | Success                                                  | Feature errors                                                                          |
| ------------------------------------------------ | ----------------------------------- | -------------------------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| POST /api/accounts/register                      | Public, registration policy applies | `{name,email,password,locale,code?}`   | 201 `{next:"sign_in"\|"confirm_email"}`                  | 403 registration_closed or invalid_code, 409 email_taken, 503 email_not_configured, 429 |
| POST /api/accounts/sign-in                       | Public                              | `{email,password,locale}`              | OK + session cookie                                      | 401 invalid_credentials, 403 email_not_verified, 429                                    |
| POST /api/accounts/google                        | Public, configured Google           | `{locale}`                             | 200 `{url:string}` + OAuth state cookie; navigate to URL | 503 google_not_configured, 400 auth_failed                                              |
| POST /api/accounts/sign-out                      | Current browser                     | `{}`                                   | OK, cookie cleared                                       | 400 auth_failed                                                                         |
| POST /api/accounts/resend-confirmation           | Public, configured SMTP             | `{email,locale}`                       | OK, neutral response                                     | 503 email_not_configured, 429                                                           |
| POST /api/accounts/request-reset                 | Public, configured SMTP             | `{email,locale}`                       | OK, neutral response for known and unknown addresses     | 503 email_not_configured, 429                                                           |
| POST /api/accounts/reset                         | Holder of a one-time reset token    | `{token,newPassword,locale}`           | OK. Prior sessions revoked                               | 400 invalid_code, 429                                                                   |
| GET /api/accounts/profile                        | Signed in                           | None                                   | 200 Profile                                              | 401                                                                                     |
| PATCH /api/accounts/profile                      | Signed in                           | `{name,locale,theme}` (all required)   | OK                                                       | 401, 403                                                                                |
| POST /api/accounts/profile/password              | Signed in, with current password    | `{currentPassword,newPassword,locale}` | OK + refreshed cookie, other sessions revoked            | 401 invalid_credentials or unauthenticated                                              |
| POST /api/accounts/profile/revoke-other-sessions | Signed in                           | `{}`                                   | OK, keeps this session                                   | 401                                                                                     |

Registration never signs the user in automatically. On `next:"sign_in"` the frontend can call sign-in with the submitted credentials. On `next:"confirm_email"`, explain delivery and show the resend action. Signed-in identity and role come from GET profile. If Google is enabled and a registration mode limits sign-up, existing Google accounts can sign in while new users must qualify through registration.

Open mode accepts ordinary registrations or a valid claim. Invitation mode requires an unexpired admin invitation. Buyers mode requires an order-bound, unexpired code and an unassigned, still-paid order for that email. A matching buyer email alone grants no rights. Required email confirmation applies to password registrations in all three modes. Invalid, mismatched, expired, revoked or spent codes return invalid_code. A code from a different policy returns registration_closed.

## Administration

The central admin guard requires a current owner or admin. Only owners can manage other owners or admins, or grant elevated roles. Every successful user-management mutation writes an audit entry. Role changes and deactivations revoke existing sessions and outstanding password reset links. The last active owner cannot be demoted, deactivated or deleted.

| Method and path                                | Access                                 | Input                                              | Success                                                                                        | Feature errors                                                  |
| ---------------------------------------------- | -------------------------------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| GET /api/admin/accounts/users                  | Admin/owner                            | Query Page plus optional search                    | 200 `{items:User[],total:number}` sorted by email                                              | 400, 401, 403                                                   |
| PATCH /api/admin/accounts/users/{id}           | Admin/owner, target rules above        | Exactly one of `{role}` or `{banned:boolean}`      | OK                                                                                             | 403 forbidden, 404 not_found, 409 last_owner                    |
| DELETE /api/admin/accounts/users/{id}          | Admin/owner, target rules above        | User id path only                                  | OK                                                                                             | 403 forbidden, 404 not_found, 409 last_owner or user_has_orders |
| POST /api/admin/accounts/users/{id}/reset-link | Admin/owner, target rules above        | `{locale}`                                         | 201 `{url:string}`, copy once, expires in one hour                                             | 403 forbidden, 404 not_found                                    |
| POST /api/admin/accounts/invitations           | Admin/owner, elevated roles owner-only | `{locale,email?,role?,courseId?,days?,sendEmail?}` | 201 `{id,code,url,delivery}`                                                                   | 400 invalid_input, 403 forbidden, 404 not_found (course)        |
| GET /api/admin/accounts/invitations            | Admin/owner                            | Query Page                                         | 200 `{items:Invitation[]}`, newest first                                                       | 400, 401, 403                                                   |
| DELETE /api/admin/accounts/invitations/{id}    | Admin/owner, elevated roles owner-only | Invitation UUID path only                          | OK                                                                                             | 403 forbidden, 404 not_found, 409 conflict (used/revoked)       |
| GET /api/admin/accounts/audit                  | Admin/owner                            | Query Page                                         | 200 `{items:[{id,actorId:string\|null,action:string,subject:string,createdAt}]}`, newest first | 400, 401, 403                                                   |

The default invitation role is learner; days is an integer 1–30 (default 7); sendEmail defaults to false and requires email when true. With an email supplied, redemption must match it. With no email, the bearer chooses an address. The optional course grants access on successful registration. The issuer must still have authority when the invitation is redeemed. Treat both URL and code as credentials. The directory never returns either again.

`delivery` is `link_only`, `queued`, or `not_configured`. Always offer the supplied link or code, including when sending was requested but SMTP was absent. Describe queued mail as queued. `Invitation` is `{id,email:string|null,role,courseId:string|null,createdAt,expiresAt,usedAt:string|null,revokedAt:string|null}`. Show redeemed and revoked states first, then compare expiry to the current time.

## Links, mail and settings

Implement `/<locale>/register?code=…`, `/<locale>/reset-password?token=…`, `/<locale>/sign-in`, and `/<locale>/profile`. Both locales use these path segments. Confirmation links go to Better Auth's GET `/api/auth/verify-email?token=…&callbackURL=…`, which redirects to the localized sign-in screen. OAuth returns through `/api/auth/callback/google` and then to the localized profile. Render startup configuration and integration state from GET /api/settings/site.

Account mail has English and Hebrew versions, a text part, HTML language and direction, and escaped links. The template keys are `verify`, `invitation`, `reset`, `welcome`, and `changed`. An additional `test` message verifies SMTP. Module notices use `accounts.email` with an encrypted payload inserted into pg-boss in the transaction. Native Better Auth confirmation/resend and reset mail use its existing `platform.email` queue. A missing mail provider leaves copyable links usable. Neutral recovery replies protect address privacy only when mailing is configured.

For payment fulfillment, `issueBuyerClaim(tx,orderId,locale)` is exported by `modules/accounts/index.ts`. Invoke it with an authenticated payment event or verified purchase flow in its existing business transaction. It returns `{code,url}` only for a paid, unassigned order. Give it only to the verified buyer or deliver it to the purchase email. Redemption serializes on the order, rechecks payment and email, then creates the user, associates the order and grants the course through the spine with source `order:<id>`. Invitation grants use `invite:<id>`.

Registration reads `settings.signupMode`, `auth.signup`, and `auth.confirmEmail`. Integration configuration is held in `auth.google` and `email.smtp`. [Settings](../settings/API.md) documents the public flags and masked owner settings. [Setup](../setup/API.md) describes first-owner creation.

For reminder and announcement recipients, import `getAccountLocale(userId, database?)` from the accounts public index. It returns the persisted profile language, falling back to site.locale. An existing transaction may be passed.
