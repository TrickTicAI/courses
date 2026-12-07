import { defineModule } from '../../platform/http/module.ts';
export default defineModule({
  id: 'privacy',
  navigation: [
    {
      path: '/personal-data',
      area: 'learner',
      label: 'title',
      icon: 'shield',
    },
    {
      path: '/admin/personal-data',
      area: 'admin',
      label: 'admin',
      icon: 'user-lock',
      order: 26,
    },
  ],
});
