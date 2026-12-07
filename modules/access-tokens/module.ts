import { defineModule } from '../../platform/http/module.ts';
export default defineModule({
  id: 'access-tokens',
  navigation: [
    { path: '/admin/developer', label: 'nav', area: 'admin', icon: 'code', order: 92 },
  ],
});
