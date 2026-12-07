import { defineModule } from '../../platform/http/module.ts';
export default defineModule({
  id: 'learning',
  navigation: [
    { path: '/admin/teaching', label: 'teaching', area: 'admin', icon: 'graduation-cap', order: 13 },
    { path: '/admin/groups', label: 'groups', area: 'admin', icon: 'users', order: 21 },
  ],
});
