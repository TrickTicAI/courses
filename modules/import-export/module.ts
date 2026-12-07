import { defineModule } from '../../platform/http/module.ts';
export default defineModule({
  id: 'import-export',
  navigation: [
    { area: 'admin', path: '/admin/import-export', label: 'title', icon: 'arrow-down-up', order: 24 },
  ],
});
