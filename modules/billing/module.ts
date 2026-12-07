import { defineModule } from '../../platform/http/module.ts';
export default defineModule({
  id: 'billing',
  navigation: [
    { path: '/memberships', label: 'selling.myPlans', area: 'learner', icon: 'credit-card' },
    {
      path: '/affiliates',
      label: 'selling.myAffiliate',
      area: 'learner',
      icon: 'tag',
      // A closed programme is not one of the learner's places; its page still says it is closed.
      when: { setting: 'billing.selling', field: 'affiliateEnabled' },
    },
    {
      path: '/admin/affiliates',
      label: 'selling.affiliate',
      area: 'admin',
      icon: 'handshake',
      order: 36,
    },
    { path: '/offers', label: 'selling.title', area: 'public', icon: 'shopping-cart', order: 30 },
    {
      path: '/admin/offers',
      label: 'selling.admin',
      area: 'admin',
      icon: 'package',
      order: 32,
    },
    { path: '/admin/orders', label: 'nav.orders', area: 'admin', icon: 'receipt', order: 30 },
    { path: '/admin/coupons', label: 'nav.coupons', area: 'admin', icon: 'tag', order: 32 },
    { path: '/admin/prices', label: 'nav.prices', area: 'admin', icon: 'banknote', order: 31 },
    {
      path: '/admin/access',
      label: 'nav.access',
      area: 'admin',
      icon: 'graduation-cap',
      order: 33,
    },
    {
      path: '/admin/payments',
      label: 'nav.payments',
      area: 'admin',
      icon: 'credit-card',
      order: 34,
    },
  ],
});
