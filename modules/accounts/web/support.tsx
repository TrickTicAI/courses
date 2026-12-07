import { UiLink } from '@platform/ui';
import { getSetting } from '../../../platform/settings';

export type SupportContact = Awaited<ReturnType<typeof supportContact>>;

/** The school's support contact from its settings: where a locked-out learner can turn. */
export async function supportContact() {
  const { email, url } = await getSetting('settings.support');
  const mail = email ? `mailto:${email}` : null;
  // The email is the direct way to ask; a help page alone still gives the learner somewhere to go.
  // The help page is offered on its own only when it is not already the main contact.
  return { primary: mail ?? url, help: mail ? url : null };
}

const linkClass = 'font-medium text-brand-text underline underline-offset-4';

export function HelpPageLink({ href, label }: { href: string; label: string }) {
  return (
    <UiLink href={href} className={linkClass}>
      {label}
    </UiLink>
  );
}

/** A card's footer line: the question, the contact link and, beside an email, the help page. */
export function SupportLine({ lead, contact, label, helpLabel }: { lead: string; contact: SupportContact; label: string; helpLabel: string }) {
  if (!contact.primary) return null;
  return (
    <>
      {lead}{' '}
      <HelpPageLink href={contact.primary} label={label} />
      {contact.help ? (
        <>
          {' · '}
          <HelpPageLink href={contact.help} label={helpLabel} />
        </>
      ) : null}
    </>
  );
}
