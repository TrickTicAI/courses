# Set up your school

After the [install](../install/with-your-agent.md), the school is locked until
its owner claims it with a one-time setup code. The setup wizard then walks
through the main settings. Every setting stays available later in
**Settings**.

## The setup code

The installer ends by printing two lines:

```text
Setup address: https://courses.example.com/en/setup
One-time setup code: 3f9c...
```

- The address opens the wizard. Replace `/en/` with `/he/` for the Hebrew
  wizard.
- The code works once. Whoever enters it first becomes the owner, so pass it
  to the owner privately and keep the terminal output out of shared logs.
- The code is also stored as `code` in `config.json` in the install
  directory. Running the installer again keeps the same code.
- If the installer was given `COURSES_OWNER_EMAIL` (or `--owner-email`), the
  owner account must use that address.
- Once the school is claimed, the code no longer works, even after a restart
  or with a new code.

## The wizard

Open the setup address. The wizard has these steps:

1. **Your account.** Enter the setup code, your name, your e-mail address and
   a password of at least 8 characters. This creates the owner account and
   signs you in. If you leave the wizard after this step, sign in as the owner
   on the setup page to continue.
2. **Your school.** The school name, an optional logo and browser-tab icon
   (as `https://` web addresses of square images) and the brand colour.
   Buttons, links and highlights follow the brand colour in light and dark
   themes; text colours adjust to stay readable.
3. **Languages.** Which languages the site offers (English, Hebrew or both),
   the main language, and the currency for prices. See
   [Languages](languages.md).
4. **Sign-up.** Who can create an account: anyone, only people you invite, or
   only buyers. Optionally require e-mail confirmation (needs e-mail first).
5. **Email.** Your SMTP server and a test message. See [E-mail](email.md).
6. **Payments.** Connect Grow (user ID and payment page code from your Grow
   business account) or Stripe (secret key and webhook signing secret), or
   both. Grow is offered first for Hebrew schools and ILS prices. Grow has not
   yet been tested against a live Grow account. See [Payments](payments.md).
7. **Google.** Optional Google sign-in for learners (see below).
8. **Finish.** **Open the school** locks the setup page for good.

Steps 2 to 7 can be skipped with **Skip for now**. A skipped step changes
nothing. Free courses work without e-mail and payments.

## Settings after setup

The owner changes everything under **Admin → Settings**
(`/<locale>/admin/settings`). Only the owner sees this page.

| Section | What it controls |
| --- | --- |
| Name, colour and background | School name, logo, tab icon, brand colour, and a background photo for the light and dark themes (or plain) |
| Languages and currency | Offered languages, main language, currency |
| Who can join | Sign-up mode and required e-mail confirmation |
| Email | SMTP server and test message |
| Payments | Grow and Stripe credentials (also on **Admin → Payments**) |
| Google sign-in | Google OAuth client ID and secret |
| Legal pages | Terms, privacy and accessibility pages, written separately in each language |

Secrets (SMTP password, Grow and Stripe credentials, Google client secret) are stored
encrypted and are never shown again. To change one, enter the full set again.
To keep it, leave that section alone.

### Sign-up modes

| Mode | Who can create an account |
| --- | --- |
| Anyone | Visitors register themselves. This is the default after setup. |
| By invitation | Only people with an invitation link or code that an admin created. |
| Buyers only | People who bought a course get a registration link with their purchase. |

The mode applies to new accounts only. With **Require e-mail confirmation**,
new password accounts must click a link before they can sign in. You can turn
it on only while e-mail is configured.

### Google sign-in

1. In Google Cloud, create an OAuth client of type "Web application".
2. Add the redirect URI shown in Settings. It is your site address followed by
   `/api/auth/callback/google`.
3. Paste the client ID and secret into **Google sign-in** and save.

The **Continue with Google** button appears only after this is saved. If
sign-up is limited to invitations or buyers, existing Google accounts can
still sign in, but new people must qualify through that mode.

### Legal pages

The footer links to the **Terms of use**, **Privacy policy** and
**Accessibility statement** pages. Write each
page in each language with headings, paragraphs, bullets, bold, italics and
links. The school is responsible for the content of these pages.

## Roles

| Role | Can |
| --- | --- |
| Owner | Everything, including Settings, payment credentials and managing other owners and admins |
| Admin | Courses, events, announcements, learners, invitations, prices, coupons, orders, refunds, manual access and analytics |
| Learner | Their own courses, progress, certificates, notifications and profile |

The installation always keeps at least one active owner.
