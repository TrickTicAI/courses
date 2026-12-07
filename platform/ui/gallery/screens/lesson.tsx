'use client';

import * as React from 'react';
import { ChevronLeft, ChevronRight, Download, FileText } from 'lucide-react';
import { Button, LessonOutline, LinkButton, Ltr, PlayerLayout, Prose, Section, VideoFrame, toast, art } from '@platform/ui';
import type { Locale } from '../lib/locales';
import { href } from '../lib/frame-data';
import { content } from '../content/school';

export function LessonScreen({ locale }: { locale: Locale }) {
  const c = content[locale];
  const l = c.lesson;
  const currentId = 'l5';
  const sections = c.course.sections.map((section) => ({
    title: section.title,
    items: section.lessons.map((lesson) => ({
      title: lesson.title,
      href: href(locale, 'screens/lesson') + '#' + lesson.id,
      state: lesson.done ? ('done' as const) : lesson.id === currentId ? ('current' as const) : ('todo' as const),
      meta: `${lesson.minutes}:00`,
    })),
  }));
  return (
    <PlayerLayout
      back={{ href: href(locale, 'screens/course'), label: c.nav.courses }}
      courseTitle={l.back}
      progress={{ value: 36, label: l.progress }}
      outlineTitle={l.curriculum}
      outline={(close) => <LessonOutline sections={sections} onNavigate={close} />}
      footer={
        <>
          <LinkButton variant="ghost" href={href(locale, 'screens/lesson') + '#l4'} className="max-sm:px-3" aria-label={l.previous}>
            <ChevronLeft aria-hidden className="icon-dir" />
            <span className="max-sm:sr-only">{l.previous}</span>
          </LinkButton>
          <Button variant="primary" art={art.cap} onClick={() => toast.success(l.complete)}>
            {l.complete}
            <ChevronRight aria-hidden className="icon-dir" />
          </Button>
        </>
      }
    >
      <VideoFrame provider="youtube" embedUrl="https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ" title={l.title} duration="9:00" />
      <h1 className="text-xl font-semibold tracking-tight text-fg sm:text-2xl">{l.title}</h1>
      <Prose dangerouslySetInnerHTML={{ __html: l.body }} />
      <Section title={l.attachments} level={2}>
        <ul className="grid gap-3 sm:grid-cols-2">
          {l.files.map((file) => (
            <li key={file.name}>
              <a
                href={'#' + file.name}
                className="flex items-center gap-3 rounded-lg border border-line bg-surface px-4 py-3 outline-none transition-colors hover:border-line-strong focus-visible:ring-2 focus-visible:ring-ring"
              >
                <FileText aria-hidden className="size-5 shrink-0 text-fg-3" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <Ltr className="truncate text-base font-medium text-fg">{file.name}</Ltr>
                  <span className="num text-sm text-fg-3">
                    <Ltr>{file.size}</Ltr>
                  </span>
                </span>
                <Download aria-hidden className="size-4 text-fg-3" />
              </a>
            </li>
          ))}
        </ul>
      </Section>
    </PlayerLayout>
  );
}
