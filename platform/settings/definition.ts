import { z } from 'zod';
export function setting<S extends z.ZodType>(schema: S, defaultValue: z.output<S>, secret = false) {
  return { schema, defaultValue, secret };
}
export type Setting = ReturnType<typeof setting>;
