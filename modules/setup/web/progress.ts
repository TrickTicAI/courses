import type { WizardStep } from '@platform/ui';

export const STEPS = ['account', 'school', 'region', 'signup', 'email', 'payments', 'google', 'finish'] as const;
export type Step = (typeof STEPS)[number];

export function stepProgress(
  current: Step,
  savedSections: ReadonlySet<string>,
  integrations: { smtp: boolean; stripe: boolean; grow: boolean; google: boolean },
) {
  const configured: Record<Step, boolean> = {
    account: true,
    school: savedSections.has('branding'),
    region: savedSections.has('region'),
    signup: savedSections.has('signup'),
    email: integrations.smtp,
    // Either payment provider takes the school's payments.
    payments: integrations.stripe || integrations.grow,
    google: integrations.google,
    finish: false,
  };
  const position = STEPS.indexOf(current);
  return STEPS.map<NonNullable<WizardStep['state']>>((step, index) => {
    if (step === current) return 'current';
    if (configured[step]) return 'done';
    return index < position ? 'skipped' : 'upcoming';
  });
}
