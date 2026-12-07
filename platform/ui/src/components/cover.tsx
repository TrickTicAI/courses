import * as React from 'react';
import { cn } from '../lib/utils';
import { art } from '../art';
import { uploadedSrc, uploadedSrcSet } from '../lib/images';

// No hooks and no 'use client': a cover drawn on the server ships no script, and the
// picture map stays out of the pages' shared bundles.

/** The pictures a course without its own cover can get; each name keeps the same one. */
const coverArt = [art.book, art.video, art.quiz, art.cap, art.sprout, art.certificate, art.globe, art.people, art.launch] as const;

// Match whole words in course copy, including common definite articles in Hebrew and Arabic.
const subjects = [
  { words: /^(?:pottery|ceramics?|clay|porcelain|gardening|קדרות|חימר|קרמיקה|גינון|فخار|خزف|طين|بستنة)$/u, picture: art.sprout },
  { words: /^(?:arts?|painting|drawing|illustration|design|branding|אמנות|אומנות|ציור|איור|עיצוב|فن|فنون|رسم|تصميم)$/u, picture: art.branding },
  { words: /^(?:films?|video|filmmaking|cinema|וידאו|צילום|קולנוע|فيديو|تصوير|سينما)$/u, picture: art.video },
  { words: /^(?:languages?|geography|travel|שפות|גאוגרפיה|لغات|جغرافيا|سفر)$/u, picture: art.globe },
  { words: /^(?:finance|accounting|budgeting|חשבונאות|תקציב|تمويل|محاسبة)$/u, picture: art.payments },
];

function subjectPicture(text: string) {
  const tokens = text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').match(/\p{L}+/gu) ?? [];
  for (const token of tokens) {
    const word = token.replace(/^(?:ה|ال)/u, '');
    const subject = subjects.find(({ words }) => words.test(word));
    if (subject) return subject.picture;
  }
}

function hash(text: string) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0)!, 16777619) >>> 0;
  return h;
}

/** A course's stand-in cover: the brand colour, two soft shapes and its 3D picture, no text. */
function GeneratedCover({ title, description, loading }: { title: string; description?: string; loading: object }) {
  const h = hash(title);
  const picture = subjectPicture(title) ?? subjectPicture(description ?? '') ?? coverArt[h % coverArt.length];
  const mirrored = (h >> 4) % 2 === 1;
  return (
    <>
      <span
        aria-hidden
        className={cn('absolute -top-[35%] -z-10 aspect-square w-[62%] rounded-full bg-brand/10', mirrored ? '-start-[14%]' : '-end-[14%]')}
      />
      <span
        aria-hidden
        className={cn('absolute -bottom-[45%] -z-10 aspect-square w-[48%] rounded-full bg-brand/10', mirrored ? '-end-[8%]' : '-start-[8%]')}
      />
      <img src={picture} alt="" aria-hidden className="absolute inset-0 m-auto h-3/4 w-auto object-contain" {...loading} />
    </>
  );
}

/* ---------- Cover: a course's picture, or its 3D art on the brand's wash ---------- */

/**
 * The picture at the top of a course card or page. With an image it shows the
 * image. Without one, a course (`title`) gets a generated cover in the brand
 * colour with one of the 3D pictures, chosen from its subject or its name so each course keeps
 * its own; the name itself is never drawn, since the card or page already says it
 * beside the cover. With only `art` it draws the brand's soft wash and that picture.
 */
export function Cover({
  src,
  art,
  title,
  description,
  alt = '',
  ratio = 'video',
  className,
  children,
  priority,
  lazy,
  sizes,
}: {
  src?: string;
  art?: string;
  /** Course copy selects the illustration when the creator has not uploaded a cover. */
  title?: string;
  description?: string;
  alt?: string;
  ratio?: 'video' | 'square' | 'wide';
  className?: string;
  children?: React.ReactNode;
  /** The page's main picture (the first cards or the course page): fetched ahead of the scripts. */
  priority?: boolean;
  /** Below the first screen (a page section after its hero): fetched only when near the screen. */
  lazy?: boolean;
  /**
   * The shown width (as for <img sizes>). With it, an uploaded picture is fetched at the
   * stored width that fits instead of at its full size.
   */
  sizes?: string;
}) {
  const loading = priority ? ({ fetchPriority: 'high' } as const) : lazy ? ({ loading: 'lazy' } as const) : {};
  return (
    <div
      data-slot="cover"
      className={cn(
        'relative isolate overflow-hidden bg-brand-wash',
        ratio === 'video' && (!src && title ? 'aspect-[4/1] max-h-36' : 'aspect-video'),
        ratio === 'square' && 'aspect-square',
        ratio === 'wide' && 'aspect-[21/9]',
        className,
      )}
    >
      {src ? (
        <img
          // sizes and srcset before src, so a browser never starts on the fallback first.
          sizes={sizes && uploadedSrcSet(src) ? sizes : undefined}
          srcSet={sizes ? uploadedSrcSet(src) : undefined}
          src={sizes ? uploadedSrc(src) : src}
          alt={alt}
          className="absolute inset-0 size-full object-cover"
          {...loading}
        />
      ) : title ? (
        <GeneratedCover title={title} description={description} loading={loading} />
      ) : (
        <>
          <span aria-hidden className="absolute -end-[12%] -top-[30%] -z-10 aspect-square w-[70%] rounded-full bg-brand opacity-15" />
          <span aria-hidden className="absolute -start-[10%] -bottom-[40%] -z-10 aspect-square w-[55%] rounded-full bg-brand-soft" />
          {art ? <img src={art} alt="" aria-hidden className="absolute inset-0 m-auto h-[62%] w-auto object-contain" {...loading} /> : null}
        </>
      )}
      {children}
    </div>
  );
}
