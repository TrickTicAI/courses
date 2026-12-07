import { describe, expect, it } from 'vitest';
import { POST } from '../../apps/web/app/theme/route';

async function switchTheme(next: string, theme = 'dark', headers?: HeadersInit) {
  return POST(new Request('http://school.test/theme', {
    method: 'POST', headers, body: new URLSearchParams({ next, theme }),
  }));
}

describe('the header theme switch', () => {
  it('sets the theme cookie and returns to the current page and query', async () => {
    const response = await switchTheme('/he/courses', 'light', {
      origin: 'http://school.test', referer: 'http://school.test/he/courses?q=music',
    });
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/he/courses?q=music');
    expect(response.headers.get('set-cookie')).toContain('courses-theme=light');
  });
  it.each(['https://other.test', '//other.test', '/\\other.test', '/dir/..//other.test', 'relative'])(
    'sends an invalid return address to the homepage: %s', async (address) => {
      expect((await switchTheme(address)).headers.get('location')).toBe('/');
    },
  );
  it('ignores a query supplied from another origin', async () => {
    const response = await switchTheme('/en', 'dark', {
      origin: 'http://school.test', referer: 'http://other.test/en?unexpected=true',
    });
    expect(response.headers.get('location')).toBe('/en');
  });
  it('accepts only supported theme values', async () => {
    const response = await switchTheme('/en', 'blue');
    expect(response.status).toBe(400);
    expect(response.headers.has('set-cookie')).toBe(false);
  });
});
