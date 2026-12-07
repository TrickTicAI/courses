import { defineModule } from '../../platform/http/module.ts';
export default defineModule({
  id: 'pages',
  navigation: [
    {
      path: '/admin/pages',
      label: 'title',
      area: 'admin',
      icon: 'globe',
      ownerOnly: true,
      order: 86,
    },
  ],
});
