import { defineModule } from '../../platform/http/module.ts';
export default defineModule({
  id: 'settings',
  navigation: [
    { path: '/admin/settings', label: 'nav.settings', area: 'admin', icon: 'settings', ownerOnly: true, order: 90 },
    { path: '/terms', label: 'nav.terms', area: 'footer' },
    { path: '/privacy', label: 'nav.privacy', area: 'footer' },
    { path: '/accessibility', label: 'nav.accessibility', area: 'footer' },
  ],
});
