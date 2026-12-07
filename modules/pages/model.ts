import { z } from 'zod';
import { isSafePageLink, kinds } from './sections';
export const slug = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(100);
export const language = z
  .string()
  .regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/)
  .max(35);
export const safeLink = z.string().trim().min(1).max(2048).refine(isSafePageLink);
export const section = z.object({
  id: z.uuid(),
  kind: z.enum(kinds),
  heading: z.string().max(200),
  text: z.string().max(16000),
  label: z.string().max(500),
  url: z.union([z.literal(''), safeLink]),
});
export const document = z.object({
  title: z.string().trim().min(1).max(200),
  searchTitle: z.string().trim().max(200),
  description: z.string().trim().max(500),
  sections: z
    .array(section)
    .max(80)
    .refine((a) => new Set(a.map((s) => s.id)).size === a.length),
});
export const link = z.object({ label: z.string().trim().min(1).max(120), href: safeLink });
export const siteLinks = z.object({ header: z.array(link).max(40), footer: z.array(link).max(40) });
export type PageDocument = z.infer<typeof document>;
export type SiteLinks = z.infer<typeof siteLinks>;
export const pagePath = (slug: string) => (slug === 'home' ? '' : '/p/' + slug);
