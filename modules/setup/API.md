# First-run setup

The installer links to `/<locale>/setup` with `locale = en | he`. It passes a random hex `SETUP_CODE` and may set `SETUP_OWNER_EMAIL`. Read the code from the owner’s form. Keep it out of URLs, logs and persistent browser storage.

| Method and path          | Access                          | Input                             | Success                                       | Feature errors                                       |
| ------------------------ | ------------------------------- | --------------------------------- | --------------------------------------------- | ---------------------------------------------------- |
| GET /api/setup/status    | Public                          | None                              | 200 `{state,codeConfigured,ownerEmailLocked}` | Shared infrastructure errors                         |
| POST /api/setup/claim    | Public, one-time installer code | JSON `{code,email,password,name}` | 201 `{id:string}`, owner created              | 400 invalid_input, 403 setup_denied, 409 email_taken |
| POST /api/setup/complete | Signed-in owner                 | JSON `{}`                         | 200 `{ok:true}`                               | 401 unauthenticated, 403 forbidden, 409 setup_locked |

`state` is `unclaimed | claimed | completed`. Both flags are booleans. Status exposes neither the expected code nor the owner address. Once claimed, a new code in the environment cannot claim the installation again. A completed installation stays locked across app restarts.

`code` is a string up to 512 characters. Claim compares the full code, normalizes a valid email (maximum 254 characters) to lowercase, trims the name (1–120 characters), and requires a password of 8–128 characters. Wrong code, consumed code, unavailable bootstrap code and a mismatch with the locked owner email all yield 403. Simultaneous claims can create at most one owner. A failed account write rolls the claim back. Set `Accept-Language: he` on the claim to initialize the owner's profile in Hebrew, otherwise English.

## Wizard sequence

1. Read status on entry. Show the claim form only while unclaimed. For a locked owner email, instruct the owner to enter the installer-specified address. When the installer code is missing, explain which bootstrap input is needed.
2. After 201, call `POST /api/accounts/sign-in {email,password,locale}` and use the returned same-origin session cookie. A claimed, unfinished installation can be resumed by signing in as an owner. Clear the submitted code and password from form state.
3. Use the owner settings API for branding, language/currency, sign-up policy, SMTP/test message, Stripe and Google. Save each submitted section. Skipping a section makes no write. The same settings endpoints remain available for later administration.
4. Complete with an authenticated POST. On subsequent visits to a completed wizard, route to the normal site. A stale second completion returns 409 and the UI can refetch status.

Errors use `{error:{code:string,requestId:string}}`. All mutation bodies are JSON, there are no query or path parameters on these three endpoints, and no setup step puts a token in the browser URL. Use `api(origin).api.setup.status.$get()`, `.claim.$post({json:{…}})`, and `.complete.$post({json:{}})` from `platform/http/client`. The client translations for server error codes live at `accounts.errors.<code>`. Common HTTP failures and the cookie contract are in [Accounts](../accounts/API.md). Section bodies and settings keys are in [Settings](../settings/API.md).

The migration recognizes a previously provisioned owner and starts that installation in the completed state. A stored closed sign-up setting becomes invitation-only. Existing accounts without a preference row use the site's default language and the system theme.
