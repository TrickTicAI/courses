# Languages

TrickTic Courses is maintained in English and Hebrew. Hebrew pages, e-mails and
certificates are laid out right to left. Six more interface languages ship as
community translations (see [Other languages](#other-languages)). Each person can choose their language,
and course content can be written in both.

## Addresses

Every page has a language prefix: `/en/...` for English and `/he/...` for
Hebrew. The site root `/` redirects to the main language. Hebrew pages set
`lang="he"` and `dir="rtl"`, so menus, forms, tables and the lesson player
mirror.

## Turn a language on or off

Open **Admin → Settings → Languages and currency** (or the **Languages** step
of the setup wizard).

- **Offered languages.** English, Hebrew or both. Turning a language off
  redirects its addresses to the same page in the main language.
- **Main language.** Used at `/`, for visitors whose language is unknown, and
  for background e-mails to people without a saved language. It must be one of
  the offered languages.
- **Currency.** The default currency for prices. See [Payments](payments.md).

## What each person sees

- Visitors see the language in the address they open.
- Signed-in people choose a language in their **Profile**. Pages and e-mails
  use it.
- Dates, times, numbers and prices are formatted for the page's language. Live
  session times show in the viewer's own time zone.

## Course content in two languages

Each course has a main language. For each language you can write the course
title and description, section titles, lesson titles and lesson content, quiz
titles, questions and answers, live session titles and announcements.

When a translation is missing, learners see the main-language text. In the
lesson editor, **Write a Hebrew version** (or English) starts a copy of the
main-language lesson for you to translate. Video blocks stay matched between
the two versions.

## Certificates and legal pages

Certificates are printed in the learner's language, with Hebrew and English
names in the right direction. The terms, privacy and accessibility pages are
written separately for each language.

## Other languages

Arabic, German, Spanish, French, Portuguese and Russian are also available as
interface languages. They start from machine translations and are marked as
community translations; corrections are welcome. Arabic, like Hebrew, is laid
out right to left. Turn them on in **Admin → Settings → Region**.

Adding another interface language needs one message file and no code changes.
See [Add an interface language](../translating/README.md).
