import { defineModule } from '../../platform/http/module.ts';
// The template for new modules. It adds no navigation: a school's visitors never see it.
export default defineModule({ id: 'sample', navigation: [] });
