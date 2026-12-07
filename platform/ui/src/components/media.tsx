'use client';

import * as React from 'react';
import { Play, Upload, X, FileText } from 'lucide-react';
import { cn, formatBytes } from '../lib/utils';
import { format, useUiStrings } from '../lib/strings';
import { Button } from './button';
import { Ltr } from './layout';

/* ---------- File upload ---------- */

export interface FileUploadProps {
  /** Accepted MIME types or extensions, as for <input accept>. */
  accept?: string[];
  /** The accepted types in words, shown under the drop area: "PNG or JPG". */
  acceptLabel: string;
  maxBytes: number;
  multiple?: boolean;
  files: File[];
  onFilesChange: (files: File[]) => void;
  /** Rejections (too large, wrong type) are reported here for the field's error. */
  onReject?: (messages: string[]) => void;
  disabled?: boolean;
  id?: string;
  className?: string;
  locale?: string;
  'aria-describedby'?: string;
}

/**
 * A drop area with a real file input behind a visible "choose a file" button.
 * States the accepted types and the size limit; lists chosen files with a
 * remove button each.
 */
export function FileUpload({
  accept,
  acceptLabel,
  maxBytes,
  multiple,
  files,
  onFilesChange,
  onReject,
  disabled,
  id,
  className,
  locale = 'en',
  ...rest
}: FileUploadProps) {
  const t = useUiStrings();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const autoId = React.useId();
  const inputId = id ?? autoId;
  const hintId = `${inputId}-hint`;
  const [over, setOver] = React.useState(false);
  const size = formatBytes(maxBytes, locale);

  const take = (list: FileList | null) => {
    if (!list) return;
    const ok: File[] = [];
    const errors: string[] = [];
    for (const file of Array.from(list)) {
      const typeOk =
        !accept ||
        accept.some((a) => (a.startsWith('.') ? file.name.toLowerCase().endsWith(a.toLowerCase()) : a.endsWith('/*') ? file.type.startsWith(a.slice(0, -1)) : file.type === a));
      if (!typeOk) errors.push(format(t.upload.wrongType, { name: file.name }));
      else if (file.size > maxBytes) errors.push(format(t.upload.tooLarge, { name: file.name, size }));
      else ok.push(file);
    }
    onReject?.(errors);
    if (ok.length) onFilesChange(multiple ? [...files, ...ok] : ok.slice(0, 1));
  };

  return (
    <div data-slot="file-upload" className={cn('flex flex-col gap-3', className)}>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (!disabled) take(e.dataTransfer.files);
        }}
        data-over={over || undefined}
        className={cn(
          'flex flex-col items-center gap-2 rounded-lg border border-dashed border-line-strong bg-surface-2/50 px-6 py-8 text-center transition-colors duration-(--motion-fast)',
          'data-over:border-brand data-over:bg-brand-soft',
          disabled && 'opacity-60',
        )}
      >
        <Upload aria-hidden className="size-6 text-fg-3" />
        <p className="text-base text-fg-2">
          {t.upload.drop}{' '}
          <Button variant="link" disabled={disabled} onClick={() => inputRef.current?.click()} aria-describedby={hintId}>
            {t.upload.choose}
          </Button>
        </p>
        <p id={hintId} className="text-sm text-fg-3">
          {format(t.upload.limits, { types: acceptLabel, size: '\u2068' + size + '\u2069' })}
        </p>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          className="sr-only"
          tabIndex={-1}
          accept={accept?.join(',')}
          multiple={multiple}
          disabled={disabled}
          aria-label={t.upload.choose}
          aria-describedby={[hintId, rest['aria-describedby']].filter(Boolean).join(' ')}
          onChange={(e) => {
            take(e.target.files);
            e.target.value = '';
          }}
        />
      </div>
      {files.length ? (
        <ul className="flex flex-col gap-2">
          {files.map((file, i) => (
            <li key={`${file.name}-${i}`} className="flex items-center gap-3 rounded-md border border-line bg-surface px-3 py-2">
              <FileText aria-hidden className="size-4 shrink-0 text-fg-3" />
              <Ltr className="min-w-0 flex-1 text-base [overflow-wrap:anywhere] text-fg">{file.name}</Ltr>
              <Ltr className="num shrink-0 text-sm text-fg-3">{formatBytes(file.size, locale)}</Ltr>
              <Button
                variant="plain"
                size="icon-sm"
                aria-label={format(t.upload.remove, { name: file.name })}
                onClick={() => onFilesChange(files.filter((_, j) => j !== i))}
              >
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/* ---------- Video frame ---------- */

export type VideoProvider = 'youtube' | 'vimeo' | 'embed' | 'protected';

const PROVIDER_NAMES: Record<VideoProvider, string> = { youtube: 'YouTube', vimeo: 'Vimeo', embed: '', protected: '' };

/**
 * A lesson video: a 16:9 frame that shows the poster and one play button, and
 * loads the provider's player only when played (fast pages, no third-party
 * requests before the learner asks).
 */
export function VideoFrame({
  provider,
  embedUrl,
  children,
  title,
  poster,
  duration,
  className,
}: {
  provider: VideoProvider;
  embedUrl?: string;
  children?: React.ReactNode;
  title: string;
  poster?: string;
  duration?: string;
  className?: string;
}) {
  const t = useUiStrings();
  const [playing, setPlaying] = React.useState(false);
  const src = React.useMemo(() => {
    if (!embedUrl) return undefined;
    const url = new URL(embedUrl);
    url.searchParams.set('autoplay', '1');
    return url.toString();
  }, [embedUrl]);
  return (
    <div data-slot="video-frame" className={cn('relative aspect-video w-full overflow-hidden rounded-xl bg-media', className)}>
      {playing ? children ?? (
        <iframe
          src={src}
          title={title}
          className="absolute inset-0 size-full border-0"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      ) : (
        <button
          type="button"
          onClick={() => setPlaying(true)}
          className="group/video absolute inset-0 flex items-center justify-center outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset"
        >
          {poster ? (
            <img src={poster} loading="lazy" onError={(event) => { event.currentTarget.hidden = true; }} alt="" className="absolute inset-0 size-full object-cover" />
          ) : (
            <span aria-hidden className="absolute inset-0 bg-[radial-gradient(120%_90%_at_30%_20%,var(--brand-hover),var(--brand-press)_55%,var(--media))]" />
          )}
          <span aria-hidden className="absolute inset-0 bg-linear-to-t from-scrim to-transparent" />
          <span className="sheen relative flex size-16 items-center justify-center rounded-full bg-brand text-on-brand shadow-glow transition-transform duration-(--motion-fast) group-hover/video:scale-105 sm:size-20">
            <Play aria-hidden className="size-7 translate-x-0.5 fill-current sm:size-8" />
          </span>
          <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4 text-start text-sm text-on-media">
            <span className="min-w-0 truncate font-medium [text-shadow:0_1px_2px_rgb(0_0_0/0.4)]">
              <span className="sr-only">{t.video.play}: </span>
              {title}
            </span>
            {duration ? (
              <span className="num shrink-0 rounded-full bg-scrim px-2 py-0.5 backdrop-blur-sm">
                <Ltr>{duration}</Ltr>
              </span>
            ) : null}
          </span>
        </button>
      )}
      {!playing && PROVIDER_NAMES[provider] ? (
        <span className="sr-only">{format(t.video.privacy, { provider: PROVIDER_NAMES[provider] })}</span>
      ) : null}
    </div>
  );
}
