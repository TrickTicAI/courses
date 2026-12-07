// Pages every browser check visits (paths below SITE_BASE).
export const pages = [
  '',
  'he/',
  'compare/',
  'changelog/',
  'docs/',
  'docs/guide/payments/',
  'docs/install/with-your-agent/',
  'he/docs/guide/setup/',
  '404.html',
];

export const site = () => {
  const url = process.env.SITE_TEST_URL;
  if (!url) throw new Error('SITE_TEST_URL is not set; run through playwright.config.ts');
  return url;
};

export type Theme = 'light' | 'dark';
// Starlight reads the stored theme before the first paint.
export const themeScript = (theme: Theme) => `localStorage.setItem('starlight-theme', '${theme}');`;
