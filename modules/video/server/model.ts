import { z } from 'zod';
import { ApiProblem } from '../../../platform/http/router';
export function input<S extends z.ZodType>(schema: S, value: unknown) {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new ApiProblem(400, 'invalid_input');
  return parsed.data;
}
export const language = z.string().regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,2}$/).refine(tag=>{
  try { return Intl.getCanonicalLocales(tag).length===1; } catch { return false; }
});
export const maximumBytes = 4 * 1024 ** 3;
