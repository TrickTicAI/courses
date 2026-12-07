import type { z } from 'zod';
import { getSetting, setSetting } from '../../../platform/settings';
import { db, type Transaction } from '../../../platform/db';
import { ApiProblem } from '../../../platform/http/router';
import { administrative, audit, type Locale, sendTestMessage } from '../../accounts';
import { setupStatus } from '../../setup';
import type { update } from './model';
async function readSite(tx: Transaction) {
  const [
    name,
    logo,
    favicon,
    brandColor,
    languages,
    defaultLanguage,
    currency,
    mode,
    confirmEmail,
    legal,
    google,
    smtp,
    stripe,
    grow,
    support,
  ] = await Promise.all([
    getSetting('site.name', tx),
    getSetting('settings.logo', tx),
    getSetting('settings.favicon', tx),
    getSetting('site.brandColor', tx),
    getSetting('settings.languages', tx),
    getSetting('site.locale', tx),
    getSetting('site.currency', tx),
    getSetting('settings.signupMode', tx),
    getSetting('auth.confirmEmail', tx),
    getSetting('settings.legal', tx),
    getSetting('auth.google', tx),
    getSetting('email.smtp', tx),
    getSetting('payments.stripe', tx),
    // Grow (Israeli payments) is kept by billing; the wizard and settings only need to know it is connected.
    getSetting('billing.grow', tx),
    getSetting('settings.support', tx),
  ]);
  return {
    site: {
      branding: { name, logo, favicon, brandColor },
      region: { languages, defaultLanguage, currency },
      signup: { mode, confirmEmail },
      support,
      legal,
      integrations: { google: !!google, smtp: !!smtp, stripe: !!stripe },
    },
    smtp: smtp
      ? {
          host: smtp.host,
          port: smtp.port,
          from: smtp.from,
          tls: smtp.tls,
          user: smtp.auth?.user ?? null,
        }
      : null,
    googleClientId: google?.clientId ?? null,
    grow: !!grow,
  };
}
export function site() {
  return db().transaction(async (tx) => (await readSite(tx)).site, {
    isolationLevel: 'repeatable read',
    accessMode: 'read only',
  });
}
export function ownerSite(headers: Headers) {
  return administrative(headers, true, async (tx) => {
    const { site, grow, ...editable } = await readSite(tx);
    // The owner also sees whether Grow is connected (the public site does not say which providers exist).
    return { ...site, ...editable, integrations: { ...site.integrations, grow } };
  });
}
export function save(headers: Headers, input: z.infer<typeof update>) {
  return administrative(headers, true, async (tx, actor) => {
    switch (input.section) {
      case 'branding':
        await setSetting('site.name', input.value.name, tx);
        await setSetting('site.brandColor', input.value.brandColor, tx);
        await setSetting('settings.logo', input.value.logo, tx);
        await setSetting('settings.favicon', input.value.favicon, tx);
        break;
      case 'region':
        await setSetting('settings.languages', input.value.languages, tx);
        await setSetting('site.locale', input.value.defaultLanguage, tx);
        await setSetting('site.currency', input.value.currency, tx);
        break;
      case 'signup':
        if (input.value.confirmEmail && !(await getSetting('email.smtp', tx)))
          throw new ApiProblem(409, 'email_not_configured');
        await setSetting('settings.signupMode', input.value.mode, tx);
        // Open sign-up starts when the setup wizard finishes, not while the owner is still configuring.
        await setSetting(
          'auth.signup',
          input.value.mode === 'open' && (await setupStatus()).state !== 'claimed',
          tx,
        );
        await setSetting('auth.confirmEmail', input.value.confirmEmail, tx);
        break;
      case 'support':
        await setSetting('settings.support', input.value, tx);
        break;
      case 'legal': {
        const pages = await getSetting('settings.legal', tx);
        pages[input.page][input.locale] = input.value;
        await setSetting('settings.legal', pages, tx);
        break;
      }
      case 'google':
        await setSetting('auth.google', input.value, tx);
        break;
      case 'stripe':
        await setSetting('payments.stripe', input.value, tx);
        break;
      case 'smtp':
        if (!input.value && (await getSetting('auth.confirmEmail', tx)))
          throw new ApiProblem(409, 'confirmation_requires_email');
        await setSetting('email.smtp', input.value, tx);
        break;
    }
    await audit(tx, actor.id, 'settings.update', input.section);
    return { ok: true } as const;
  });
}
export async function testMail(headers: Headers, to: string, locale: Locale) {
  await administrative(headers, true, async (tx, actor) => {
    await audit(tx, actor.id, 'settings.test_email', 'smtp');
  });
  return sendTestMessage(to, locale);
}
