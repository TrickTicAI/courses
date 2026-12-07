- **Grow has not yet been tested against a live Grow account.** It was built
  against Grow's published API and tested with a local double of it. Stripe
  likewise has not been tested with live keys by the maintainer. If you take
  real payments, please report any problem in the project's issues.
- Grow takes one-time purchases in ILS (single courses and bundles).
  Memberships and instalments need Stripe.
- Refunds from the admin pages return the full amount. A partial refund made in
  the Stripe Dashboard is recorded and also removes that order's access.
- Invoices and credit notes are PDF documents from the school. They are not
  submitted to a tax authority and carry no Israeli allocation number.
- Live sessions link to an external meeting (for example Zoom or Meet); there
  is no built-in live video.
- No import from other course platforms, and no SCORM, LTI or SAML sign-in.
- Six interface languages besides English and Hebrew (Arabic, German, Spanish,
  French, Portuguese, Russian) are machine translations awaiting review.
- Web only: there is no mobile app.
