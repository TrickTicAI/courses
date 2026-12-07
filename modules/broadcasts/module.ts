import { defineModule } from '../../platform/http/module.ts';
export default defineModule({
  id: 'broadcasts',
  navigation: [
    {
      path: '/admin/broadcasts',
      area: 'admin',
      icon: 'mail',
      order: 25,
      label: 'title',
    },
  ],
});
