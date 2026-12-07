import { z } from 'zod';
const config = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  APP_URL: z.url({ protocol: /^https?$/ }),
  SECRET_KEY: z.string().min(32),
});
export const bootstrap = () => config.parse(process.env);
