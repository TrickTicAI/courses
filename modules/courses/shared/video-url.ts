/** Video links the release accepts, shared by the server's validation and the editor. No dependencies: safe in the browser. */
interface VideoProvider {
  name: string;
  embed(url: URL): string | null;
}
const providers: VideoProvider[] = [
  {
    name: 'youtube',
    embed(url) {
      const hosts = ['www.youtube.com', 'youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com'];
      const key =
        url.hostname === 'youtu.be'
          ? url.pathname.slice(1)
          : hosts.includes(url.hostname)
            ? url.pathname === '/watch'
              ? url.searchParams.get('v')
              : /^\/(?:embed|shorts|live)\/([^/]+)$/.exec(url.pathname)?.[1]
            : null;
      return key && /^[A-Za-z0-9_-]{11}$/.test(key)
        ? 'https://www.youtube-nocookie.com/embed/' + key
        : null;
    },
  },
  {
    name: 'vimeo',
    embed(url) {
      const match =
        ['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'].includes(url.hostname) &&
        /^\/(?:video\/)?(\d{1,15})(?:\/([a-zA-Z0-9]{6,32}))?\/?$/.exec(url.pathname);
      if (!match) return null;
      const hash = url.searchParams.get('h') ?? match[2];
      return (
        'https://player.vimeo.com/video/' +
        match[1] +
        (hash && /^[a-z0-9]{6,32}$/i.test(hash) ? '?h=' + hash : '')
      );
    },
  },
];
// Generic embed URL input goes through the same enabled-provider allowlist.
export function resolveVideo(value: string) {
  if (/^\/api\/video\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value)) return {provider:'protected', src:value};
  const url = URL.parse(value);
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  for (const provider of providers) {
    const src = provider.embed(url);
    if (src) return { provider: provider.name, src };
  }
  return null;
}
