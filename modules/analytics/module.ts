import { defineModule } from '../../platform/http/module.ts';
export default defineModule({
  id: 'analytics',
  navigation: [{ path: '/admin/analytics', label: 'nav', area: 'admin', icon: 'chart-line', order: 40 }],
});
