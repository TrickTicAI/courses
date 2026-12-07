---
title: How TrickTic Courses compares
description: An honest comparison of TrickTic Courses with hosted course platforms and other self-hosted options, including where it is weaker.
editUrl: false
---

*Written in December 2026. Other products change often; check their current plans, prices and features yourself before you decide. This page describes kinds of products in general terms and does not quote anyone's prices.*

TrickTic Courses is one of three broad ways to sell online courses:

- **Hosted course platforms** such as Teachable, Thinkific and Kajabi. You pay the company, it runs everything.
- **Self-hosted learning systems** such as Moodle, or a WordPress plugin such as LearnDash. You run the software, often with plugins for selling.
- **TrickTic Courses**: a self-hosted course *shop and school* in one application, free and open source, built Hebrew-first.

## At a glance

| | Hosted platforms (Teachable, Thinkific, Kajabi) | Moodle | LearnDash (WordPress) | TrickTic Courses |
| --- | --- | --- | --- | --- |
| Software cost | Monthly or yearly plan; some plans add a transaction fee | Free, open source (GPL) | Paid yearly licence, plus WordPress hosting and plugins | Free, open source (Apache-2.0) |
| Who runs the servers | The company | You or a hosting partner | You or your WordPress host | You |
| Updates, backups, security | Done for you | You | You (WordPress, theme and plugins) | You, with a built-in update, backup and restore command |
| Maturity | Established commercial products | Over twenty years, very large community | Established, large WordPress ecosystem | **Young project, started in 2026, small community so far** |
| Selling | Built in | Basic payment gateways; more through plugins | Built in or through WooCommerce and add-ons | Built in: Stripe (one-off, bundles, memberships, instalments) and Grow (Israel, one-off) with your own account |
| Hebrew and right to left | Varies; try it on a trial | Hebrew language pack and RTL themes | Depends on the WordPress theme and plugins | Built in for every screen, e-mail and certificate |
| Mobile app | Available on several of them | Official mobile app | Depends on add-ons | **No mobile app**; works in a phone browser |
| Marketing tools (funnels, sites, e-mail sequences) | Strong, especially on all-in-one platforms | Not its focus | Through other WordPress plugins | Basic: announcements, coupons, checkout reminders, affiliates |
| Extensions | App stores and integrations | Thousands of plugins | The WordPress plugin ecosystem | **No plugin marketplace**; features are modules in the source code |

## Where TrickTic Courses is weaker

- **You host and maintain it yourself.** You need a Linux server with Docker, a domain for HTTPS and someone (or an AI agent) to run updates and keep backups. A hosted platform does this for you.
- **It is young.** It has had far fewer real schools, learners and payments through it than any of the products above. Expect rough edges and report them.
- **Payments are not yet proven on live accounts.** Stripe and Grow are covered by automated tests, but the maintainers have not yet run either against a live merchant account. **Grow has not yet been tested against a live Grow account.** Early users, please report anything that goes wrong.
- **No mobile app.** Learners use the website on their phone.
- **A smaller feature set for marketing and community** than all-in-one platforms such as Kajabi, and far fewer integrations than WordPress or Moodle.
- **No support team.** Help comes from the documentation, the issue tracker and the community.

## Where it is stronger

- **No platform fee and no subscription for the software.** You pay for your server and your payment provider's own fees.
- **Your data and your learners stay on your server**, in a PostgreSQL database you can back up and move.
- **Hebrew-first.** Right-to-left layout, Hebrew e-mails and certificates, and an Israeli payment provider (Grow) are part of the product, not add-ons.
- **One application for shop and school**: courses, checkout, invoices, certificates, live sessions and analytics without assembling plugins.
- **Open source under Apache-2.0**: read it, change it and run it as you like.

## Which to choose

- Choose a **hosted platform** if you do not want to run a server, need a mobile app or strong marketing funnels today, or want a support team.
- Choose **Moodle** for an institution's learning system with many teachers, grading workflows and standards such as SCORM.
- Choose **LearnDash** if your business already runs on WordPress and you want courses inside that site.
- Choose **TrickTic Courses** if you want to own the whole school on your server, sell in Hebrew or English with your own Stripe or Grow account, and are comfortable being an early user.

See [all documentation](../docs/) and the [install guide](../docs/install/with-your-agent/).
