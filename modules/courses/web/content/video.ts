/**
 * Video providers behind one small interface. The server stores canonical
 * YouTube (privacy-enhanced) and Vimeo player URLs; each provider here knows how
 * to turn that into a player URL that reports its time, and how to listen to
 * the player's messages without loading any third-party script. A protected
 * video host can be added later as another entry.
 */
export type ProviderId = 'youtube' | 'vimeo' | 'embed' | 'protected';

export interface VideoProvider {
  id: ProviderId;
  /** Whether this provider plays the stored URL. */
  matches(src: URL): boolean;
  /** The player URL with its message API switched on. */
  playerUrl(src: URL, pageOrigin: string): string;
  /** Starts listening to the player; calls onTime with seconds watched and the duration. Returns a stop function. */
  subscribe(iframe: HTMLIFrameElement, onTime: (seconds: number, duration: number) => void): () => void;
}

function listen(origin: string, handle: (data: Record<string, unknown>) => void) {
  const handler = (event: MessageEvent) => {
    if (event.origin !== origin) return;
    let data: unknown = event.data;
    if (typeof data === 'string') {
      try {
        data = JSON.parse(data);
      } catch {
        return;
      }
    }
    if (data && typeof data === 'object') handle(data as Record<string, unknown>);
  };
  window.addEventListener('message', handler);
  return () => window.removeEventListener('message', handler);
}

const youtube: VideoProvider = {
  id: 'youtube',
  matches: (src) => /(^|\.)youtube(-nocookie)?\.com$/.test(src.hostname),
  playerUrl(src, pageOrigin) {
    const url = new URL(src);
    url.searchParams.set('enablejsapi', '1');
    url.searchParams.set('origin', pageOrigin);
    url.searchParams.set('rel', '0');
    return url.toString();
  },
  subscribe(iframe, onTime) {
    const origin = new URL(iframe.src).origin;
    let duration = 0;
    const stop = listen(origin, (data) => {
      const info = data.info as { currentTime?: number; duration?: number } | undefined;
      if (!info) return;
      if (typeof info.duration === 'number' && info.duration > 0) duration = info.duration;
      if (typeof info.currentTime === 'number' && duration > 0) onTime(info.currentTime, duration);
    });
    // The iframe API starts posting its state once a page says it is listening.
    const hello = () => iframe.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), origin);
    hello();
    const timer = window.setInterval(hello, 2000);
    window.setTimeout(() => window.clearInterval(timer), 10000);
    return () => {
      window.clearInterval(timer);
      stop();
    };
  },
};

const vimeo: VideoProvider = {
  id: 'vimeo',
  matches: (src) => src.hostname === 'player.vimeo.com',
  playerUrl(src) {
    const url = new URL(src);
    url.searchParams.set('api', '1');
    url.searchParams.set('dnt', '1');
    return url.toString();
  },
  subscribe(iframe, onTime) {
    const origin = new URL(iframe.src).origin;
    const post = (method: string, value?: string) => iframe.contentWindow?.postMessage(JSON.stringify({ method, value }), origin);
    const stop = listen(origin, (data) => {
      if (data.event === 'ready') post('addEventListener', 'timeupdate');
      if (data.event === 'timeupdate') {
        const d = data.data as { seconds?: number; duration?: number } | undefined;
        if (d && typeof d.seconds === 'number' && typeof d.duration === 'number' && d.duration > 0) onTime(d.seconds, d.duration);
      }
    });
    post('addEventListener', 'timeupdate');
    return stop;
  },
};

/** Any other allowed embed: plays, but reports nothing. */
const embed: VideoProvider = {
  id: 'embed',
  matches: () => true,
  playerUrl: (src) => src.toString(),
  subscribe: () => () => undefined,
};

const protectedVideo: VideoProvider = { ...embed, id: 'protected', matches: url => /^\/api\/video\/[a-f0-9-]{36}$/.test(url.pathname) };
export const providers: VideoProvider[] = [youtube, vimeo, protectedVideo, embed];

export function providerFor(src: string): VideoProvider {
  try {
    const url = new URL(src, "https://courses.invalid");
    return providers.find((p) => p.matches(url)) ?? embed;
  } catch {
    return embed;
  }
}

/**
 * Turns a stream of player times into the whole percentages worth sending: the
 * highest point reached, reported every 5 points and at 90 (completion).
 */
export function percentTracker(start: number, send: (percent: number) => void) {
  let best = start;
  let sent = start;
  return (seconds: number, duration: number) => {
    const percent = Math.min(100, Math.floor((seconds / duration) * 100 + (duration - seconds < 1.5 ? 1 : 0)));
    if (percent <= best) return;
    best = percent;
    if (best - sent >= 5 || (best >= 90 && sent < 90) || best === 100) {
      sent = best;
      send(best);
    }
  };
}
