'use client';

import { direction } from '../../../../platform/i18n/locales';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Download, ExternalLink, FileText } from 'lucide-react';
import { Alert, Prose, VideoFrame } from '@platform/ui';
import type { Block, Locale } from '../../server/content';
import { percentTracker, providerFor } from './video';

const ProtectedPlayer = React.lazy(() => import('./protected-player'));

const mediaUrl = (id: string) => `/api/courses/media/${id}`;

/**
 * A lesson video: the poster and play button first, the provider's player only
 * after play, and its watch position reported as whole percentages.
 */
export function LessonVideo({
  src,
  title,
  watched = 0,
  onPercent,
}: {
  src: string;
  title: string;
  watched?: number;
  onPercent?: (percent: number) => void;
}) {
  const provider = providerFor(src);
  const holder = React.useRef<HTMLDivElement>(null);
  const [url, setUrl] = React.useState(src);
  const report = React.useRef(onPercent);
  report.current = onPercent;
  React.useEffect(() => {
    try {
      setUrl(provider.playerUrl(new URL(src), window.location.origin));
    } catch {
      setUrl(src);
    }
  }, [provider, src]);
  React.useEffect(() => {
    const root = holder.current;
    if (!root || !report.current) return;
    let stop: (() => void) | undefined;
    const track = percentTracker(watched, (p) => report.current?.(p));
    const attach = () => {
      const frame = root.querySelector('iframe');
      if (!frame || stop) return;
      const start = () => {
        stop?.();
        stop = provider.subscribe(frame, track);
      };
      frame.addEventListener('load', start, { once: true });
    };
    const observer = new MutationObserver(attach);
    observer.observe(root, { childList: true, subtree: true });
    attach();
    return () => {
      observer.disconnect();
      stop?.();
    };
    // The tracker starts from the progress known when the lesson opened.
  }, [provider, url]);
  return (
    <div ref={holder} data-provider={provider.id}>
      {provider.id === 'protected' ? (
        <VideoFrame provider="protected" title={title} poster={src+'/poster'}>
          <React.Suspense><ProtectedPlayer src={src} title={title} watched={watched} onPercent={onPercent} /></React.Suspense>
        </VideoFrame>
      ) : <VideoFrame provider={provider.id} embedUrl={url} title={title} />}
    </div>
  );
}

function Attachment({ assetId, label }: { assetId: string; label: string }) {
  const t = useTranslations('courses.lesson');
  const uiLocale = useLocale();
  return (
    <a
      href={mediaUrl(assetId)}
      download
      className="not-prose flex items-center gap-3 rounded-lg border border-line bg-surface px-4 py-3 no-underline outline-none transition-colors hover:border-line-strong focus-visible:ring-2 focus-visible:ring-ring"
    >
      <FileText aria-hidden className="size-5 shrink-0 text-fg-3" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-base font-medium text-fg">{label}</span>
        <span lang={uiLocale} dir="auto" className="text-sm text-fg-3">{t('download')}</span>
      </span>
      <Download aria-hidden className="size-4 text-fg-3" />
    </a>
  );
}

const calloutTone = { info: 'info', tip: 'success', warning: 'warning' } as const;

/**
 * Lesson content for learners and the editor's preview. Every string renders
 * as a React text node; there is no HTML from the database anywhere.
 */
export function Blocks({
  blocks,
  contentLocale,
  title,
  watched,
  onVideoPercent,
}: {
  blocks: Block[];
  contentLocale: Locale;
  title: string;
  watched?: Record<string, number>;
  onVideoPercent?: (videoId: string, percent: number) => void;
}) {
  const t = useTranslations('courses.lesson');
  const uiLocale = useLocale();
  return (
    <Prose lang={contentLocale} dir={direction(contentLocale)} className="flex flex-col">
      {blocks.map((block, i) => {
        switch (block.type) {
          case 'paragraph':
            return (
              <p key={i} className="whitespace-pre-line">
                {block.text}
              </p>
            );
          case 'heading':
            return React.createElement(block.level === 4 ? 'h4' : `h${block.level}`, { key: i }, block.text);
          case 'list':
            return React.createElement(
              block.ordered ? 'ol' : 'ul',
              { key: i },
              block.items.map((item, j) => <li key={j}>{item}</li>),
            );
          case 'image':
            return (
              <figure key={i}>
                <img src={mediaUrl(block.assetId)} alt={block.alt} loading="lazy" />
              </figure>
            );
          case 'link':
            return (
              <p key={i}>
                <a href={block.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1.5">
                  {block.text}
                  <ExternalLink aria-hidden className="icon-dir size-4" />
                  <span lang={uiLocale} className="sr-only">{t('opensNewTab')}</span>
                </a>
              </p>
            );
          case 'code':
            return (
              <pre key={i} dir="ltr" aria-label={block.language || t('code')}>
                <code>{block.code}</code>
              </pre>
            );
          case 'callout':
            return <Alert key={i} tone={calloutTone[block.tone]} title={block.text} className="not-prose" />;
          case 'video':
            return (
              <div key={i} className="not-prose">
                <LessonVideo
                  src={block.src}
                  title={title}
                  watched={watched?.[block.id] ?? 0}
                  onPercent={onVideoPercent ? (p) => onVideoPercent(block.id, p) : undefined}
                />
              </div>
            );
          case 'attachment':
            return <Attachment key={i} assetId={block.assetId} label={block.label} />;
        }
      })}
      {blocks.length === 0 ? <p lang={uiLocale} dir="auto" className="text-fg-3">{t('empty')}</p> : null}
    </Prose>
  );
}

