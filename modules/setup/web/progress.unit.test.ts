import { expect, it } from 'vitest';
import { stepProgress } from './progress';

it('distinguishes saved settings, active integrations and steps left for later at the finish', () => {
  expect(stepProgress('finish', new Set(['branding', 'signup']), { smtp: true, stripe: false, grow: false, google: false }))
    .toEqual(['done', 'done', 'skipped', 'done', 'done', 'skipped', 'skipped', 'current']);
});

it('retains configured later steps when revisiting a step and leaves future choices open', () => {
  expect(stepProgress('school', new Set(['branding']), { smtp: false, stripe: false, grow: false, google: true }))
    .toEqual(['done', 'current', 'upcoming', 'upcoming', 'upcoming', 'upcoming', 'done', 'upcoming']);
});

it('counts payments as done with either provider', () => {
  const payments = (stripe: boolean, grow: boolean) =>
    stepProgress('finish', new Set(), { smtp: false, stripe, grow, google: false })[5];
  expect(payments(false, true)).toBe('done');
  expect(payments(true, false)).toBe('done');
  expect(payments(true, true)).toBe('done');
  expect(payments(false, false)).toBe('skipped');
});
