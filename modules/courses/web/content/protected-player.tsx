'use client';
import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import Hls from 'hls.js';
import { Alert, Button, Ltr } from '@platform/ui';
import { percentTracker } from './video';
import { call } from '../lib/client';
type Playback = {
  url: string;
  expires: number;
  remember: boolean;
  position: number | null;
  watermark: string | null;
  captions: { lang: string; url: string }[];
};
export default function ProtectedPlayer({
  src,
  title,
  watched,
  onPercent,
}: {
  src: string;
  title: string;
  watched: number;
  onPercent?: (percent: number) => void;
}) {
  const locale = useLocale();
  const t = useTranslations('video');
  const video = useRef<HTMLVideoElement>(null);
  const report = useRef(onPercent);
  report.current = onPercent;
  const start = useRef(watched);
  const [data, setData] = useState<Playback>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const [corner, setCorner] = useState(0);
  const [rate, setRate] = useState(1);
  useEffect(() => {
    const el = video.current!;
    const track = percentTracker(start.current, (p) => report.current?.(p));
    let remember = false,
      lastSaved = -1;
    const savePosition = () => {
      if (!remember || !Number.isFinite(el.duration)) return;
      const seconds = el.ended ? 0 : Math.floor(el.currentTime);
      if (seconds === lastSaved) return;
      lastSaved = seconds;
      void fetch(src + '/position', {
        method: 'POST',
        keepalive: true,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ seconds }),
      }).catch(() => undefined);
    };
    const time = () => {
      if (el.duration > 0) {
        track(el.currentTime, el.duration);
        if (Math.abs(el.currentTime - lastSaved) >= 10) savePosition();
        setCorner(Math.floor(el.currentTime / 8) % 4);
      }
    };
    window.addEventListener('pagehide', savePosition);
    el.addEventListener('pause', savePosition);
    el.addEventListener('ended', savePosition);
    el.addEventListener('timeupdate', time);
    let closed = false;
    let timer: ReturnType<typeof setTimeout>;
    let hls: Hls | undefined;
    let loaded: (() => void) | undefined;
    async function refresh(initial: boolean) {
      try {
        const result = await call<Playback>('GET', src);
        if (closed) return;
        const resume = initial ? null : el.currentTime;
        const play = initial || !el.paused;
        const speed = el.playbackRate;
        hls?.destroy();
        if (loaded) el.removeEventListener('loadedmetadata', loaded);
        loaded = () => {
          remember = result.remember;
          const seconds =
            resume ??
            result.position ??
            (start.current >= 99 ? 0 : (el.duration * start.current) / 100);
          if (Number.isFinite(seconds)) el.currentTime = seconds;
          el.playbackRate = speed;
          if (play) void el.play().catch(() => undefined);
        };
        el.addEventListener('loadedmetadata', loaded, { once: true });
        setFailed(false);
        setData(result);
        if (el.canPlayType('application/vnd.apple.mpegurl')) el.src = result.url;
        else if (Hls.isSupported()) {
          hls = new Hls();
          hls.on(Hls.Events.ERROR, (_, e) => {
            if (e.fatal && !closed) setFailed(true);
          });
          hls.loadSource(result.url);
          hls.attachMedia(el);
        } else throw Error('HLS unavailable');
        timer = setTimeout(
          () => void refresh(false),
          Math.max(1000, result.expires * 1000 - Date.now() - 30000),
        );
      } catch {
        if (!closed) setFailed(true);
      }
    }
    setFailed(false);
    void refresh(true);
    return () => {
      savePosition();
      window.removeEventListener('pagehide', savePosition);
      el.removeEventListener('pause', savePosition);
      el.removeEventListener('ended', savePosition);
      closed = true;
      clearTimeout(timer);
      hls?.destroy();
      if (loaded) el.removeEventListener('loadedmetadata', loaded);
      el.removeEventListener('timeupdate', time);
      el.removeAttribute('src');
      el.load();
    };
  }, [src, attempt]);
  const positions = ['start-2 top-2', 'end-2 top-2', 'end-2 bottom-12', 'start-2 bottom-12'];
  return (
    <div className="relative flex h-full flex-col bg-media">
      <video
        ref={video}
        aria-label={title}
        controls
        playsInline
        className="min-h-0 w-full flex-1"
        onError={() => {
          if (video.current?.currentSrc) setFailed(true);
        }}
      >
        {data?.captions.map((c) => (
          <track
            key={c.lang}
            kind="subtitles"
            src={c.url}
            srcLang={c.lang}
            label={new Intl.DisplayNames([locale], { type: 'language' }).of(c.lang) ?? c.lang}
            default={c.lang === locale}
          />
        ))}
      </video>
      {data?.watermark && (
        <span
          aria-hidden
          className={
            'pointer-events-none absolute rounded-sm bg-scrim px-2 text-xs text-on-media ' +
            positions[corner]
          }
        >
          <Ltr>{data.watermark}</Ltr>
        </span>
      )}
      <div className="flex items-center justify-end px-2">
        <Button
          size="sm"
          variant="inverse"
          onClick={() => {
            const speeds = [0.75, 1, 1.25, 1.5, 2];
            const next = speeds[(speeds.indexOf(rate) + 1) % speeds.length];
            video.current!.playbackRate = next;
            setRate(next);
          }}
        >
          {t('speed', { rate })}
        </Button>
      </div>
      {failed && (
        <div className="absolute inset-0 grid place-content-center bg-media">
          <Alert tone="warning" title={t('playbackFailed')} />
          <Button onClick={() => retry((v) => v + 1)}>{t('retry')}</Button>
        </div>
      )}
    </div>
  );
}
