export const kinds = ['hero', 'text', 'image', 'courses', 'quote', 'faq', 'cta'] as const;

export function isSafePageLink(value: string) {
  const link = value.trim();
  if (!link || link.length > 2048 || /[\\\s\p{Cc}]/u.test(link)) return false;
  if (link.startsWith('/')) return !link.startsWith('//');
  const url = URL.parse(link);
  return url?.protocol === 'https:' && !url.username && !url.password;
}
