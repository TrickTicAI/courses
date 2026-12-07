'use client';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button, cn, uploadedSrc, uploadedSrcSet } from '@platform/ui';

/**
 * A page can use local media directly. Visiting an external image host is the reader's choice.
 * An uploaded picture comes at the stored width that fits its shown size.
 */
export function SiteImage({ src, alt, featured = false }: { src: string; alt: string; featured?: boolean }) {
  const t = useTranslations('pages');
  const [permitted, setPermitted] = useState(false);
  const local = src.startsWith('/');
  useEffect(() => {
    setPermitted(!local && new URL(src).origin === window.location.origin);
  }, [local, src]);
  if (local || permitted)
    return (
      <img
        sizes={uploadedSrcSet(src) && (featured ? '(min-width: 1024px) 600px, 100vw' : '(min-width: 896px) 896px, 100vw')}
        srcSet={uploadedSrcSet(src)}
        src={uploadedSrc(src)}
        alt={alt}
        loading={featured ? 'eager' : 'lazy'}
        fetchPriority={featured ? 'high' : undefined}
        referrerPolicy="no-referrer"
        className={cn('mx-auto block h-auto max-w-full rounded-lg', featured && 'max-h-52 object-contain md:max-h-80')}
      />
    );
  const host = new URL(src).hostname;
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-line-strong bg-surface-2 px-5 py-8 text-center">
      <p className="max-w-prose text-base text-fg-2">{t('externalImage', { host })}</p>
      <Button variant="secondary" onClick={() => setPermitted(true)}>
        {t('loadImage', { name: alt })}
      </Button>
    </div>
  );
}
