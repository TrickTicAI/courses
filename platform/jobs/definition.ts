import { z } from 'zod';
export function job<S extends z.ZodType>(
  name: string,
  schema: S,
  process: (payload: z.output<S>) => Promise<void>,
) {
  return { name, run: (payload: unknown) => process(schema.parse(payload)) };
}
