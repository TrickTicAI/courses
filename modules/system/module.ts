import { defineModule } from '../../platform/http/module.ts';

export default defineModule({
  id: 'system',
  navigation: [
    { path: '/admin/system', area: 'admin', label: 'title', icon: 'activity', order: 95 },
  ],
});
