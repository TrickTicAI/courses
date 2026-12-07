# E-mail

TrickTic Courses sends e-mail through any SMTP server: your mail host,
Postmark, Mailgun, Amazon SES and others. E-mail is optional. Without it, the
school still works, and links that would be mailed are shown for you to share.

## Connect an SMTP server

Open **Admin → Settings → Email** (or the **Email** step of the setup wizard)
and enter:

| Field | Value |
| --- | --- |
| Server | The SMTP host name from your provider |
| Port | Usually 587 for STARTTLS or 465 for TLS |
| Security | **STARTTLS** or **TLS** (implicit TLS) |
| Send from | The sender address learners see. Your provider must allow it. |
| User name and password | Optional, if your provider needs them |

Save, then send a **test message** to yourself. A success means the server
accepted the message; check that it arrived. The password is stored encrypted
and is never shown again; enter it again whenever you change the settings.

Before you disconnect e-mail, turn off **Require e-mail confirmation** under
**Who can join**.

## What is sent

Every message has an English and a Hebrew version, each with a plain-text and
an HTML part. A message caused by something the person did uses the language
of the page they were on. Background messages, such as reminders and
announcements, use the person's saved language, then the school's main
language.

| Message | When |
| --- | --- |
| Confirm your e-mail address | A new password account registers while e-mail confirmation is required, or asks for the link again |
| Welcome | Someone registers a new account |
| You have been invited | An admin creates an invitation with **send e-mail** on |
| Reset your password | Someone asks for a password reset link |
| Your password has changed | A password is changed or reset |
| Test e-mail | The owner sends a test message |
| Payment receipt | A paid order is confirmed |
| Your course purchase | A purchase or free enrolment is confirmed; for a guest it contains the link to set up their account |
| Course access granted | A learner first gets access to a course, or an admin grants access by hand |
| Course access revoked | An admin revokes access granted by hand |
| Live event reminder | Before a live session, when the session has a reminder |
| Certificate of completion | A learner earns a certificate |
| School announcement | An admin sends an announcement |

The last four also appear as in-app notifications, which work without e-mail.

## Without e-mail

- Invitations and admin-made password reset links are shown to copy and send
  yourself.
- Learners cannot reset a forgotten password themselves; an admin can create a
  reset link for them under **Admin → People**.
- E-mail confirmation cannot be required.
- Guests cannot buy without an account; buyers sign in first.
- Notifications still appear in the app.

## Delivery

Mail is queued in the database together with the change that caused it, and
the worker process sends it. If the SMTP server fails, the worker retries with
a growing delay. Check `./courses logs` in the install directory if mail does
not arrive (see [Operations](../operations/install.md)).
