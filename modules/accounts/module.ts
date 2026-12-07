import { defineModule } from '../../platform/http/module.ts';
export default defineModule({
  id: 'accounts',
  navigation: [
    { path: '/admin/sign-in', label:'security.title', area:'admin',ownerOnly:true,icon:'key-round',order:91 },
    { path: '/admin/users', label: 'nav.users', area: 'admin', icon: 'users', order: 20 },
    { path: '/profile', label: 'nav.profile', area: 'learner', icon: 'user' },
  ],
});
