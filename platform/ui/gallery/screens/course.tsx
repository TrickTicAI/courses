'use client';

import * as React from 'react';
import { Check, CircleCheck, FileText, ListChecks, Lock, PlayCircle, ShieldCheck } from 'lucide-react';
import {
  Accordion,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
  Avatar,
  Badge,
  Breadcrumb,
  Card,
  Container,
  LinkButton,
  Section,
  VideoFrame,
  art,
} from '@platform/ui';
import type { Locale } from '../lib/locales';
import { SitePublicFooter, SitePublicHeader, href } from '../lib/frame-data';
import { content, type Lesson } from '../content/school';

const kindIcon = (kind: Lesson['kind']) =>
  kind === 'quiz' ? <ListChecks aria-hidden /> : kind === 'text' ? <FileText aria-hidden /> : <PlayCircle aria-hidden />;

function BuyCard({ locale }: { locale: Locale }) {
  const c = content[locale].course;
  return (
    <Card className="gap-5 p-5 sm:p-6">
      <div className="flex items-baseline gap-3">
        <span className="num text-2xl font-semibold text-fg">{c.price}</span>
        <s className="num text-md text-fg-3">{c.oldPrice}</s>
      </div>
      <div className="flex flex-col gap-2">
        <LinkButton variant="primary" size="lg" block href={href(locale, 'frames/sign-in')} art={art.payments}>
          {c.buy}
        </LinkButton>
        <LinkButton variant="ghost" size="lg" block href={href(locale, 'screens/lesson')}>
          {c.preview}
        </LinkButton>
      </div>
      <div className="flex flex-col gap-3 border-t border-line pt-5">
        <h2 className="text-sm font-semibold text-fg">{c.includesTitle}</h2>
        <ul className="flex flex-col gap-2.5">
          {c.includes.map((item) => (
            <li key={item} className="flex items-center gap-2.5 text-base text-fg-2">
              <Check aria-hidden className="size-4 shrink-0 text-success" />
              {item}
            </li>
          ))}
        </ul>
      </div>
      <p className="flex items-center gap-2 text-sm text-fg-3">
        <ShieldCheck aria-hidden className="size-4" />
        {c.guarantee}
      </p>
    </Card>
  );
}

export function CourseScreen({ locale }: { locale: Locale }) {
  const all = content[locale];
  const c = all.course;
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <SitePublicHeader locale={locale} current="courses" />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <Container className="flex flex-col gap-8 py-8 sm:py-10">
          <Breadcrumb items={[{ label: c.crumbs[0], href: href(locale, 'screens/home') }, { label: c.crumbs[1] }]} />
          <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] xl:gap-14">
            <div className="flex min-w-0 flex-col gap-10">
              <header className="flex flex-col gap-4">
                <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">{c.title}</h1>
                <p className="max-w-2xl text-md text-fg-2">{c.subtitle}</p>
                <ul className="flex flex-wrap gap-2">
                  {c.meta.map((m, i) => (
                    <li key={m}>
                      <Badge tone={i === 0 ? 'brand' : 'neutral'}>{m}</Badge>
                    </li>
                  ))}
                </ul>
              </header>

              <VideoFrame provider="youtube" embedUrl="https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ" title={c.trailer} duration="2:14" />

              <div className="lg:hidden">
                <BuyCard locale={locale} />
              </div>

              <Section title={c.learnTitle}>
                <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
                  {c.learn.map((item) => (
                    <li key={item} className="flex items-start gap-3 text-base text-fg-2">
                      <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-brand-text" />
                      {item}
                    </li>
                  ))}
                </ul>
              </Section>

              <Section title={c.contentTitle} description={c.contentMeta}>
                <Accordion multiple defaultValue={['s1']} className="rounded-lg border border-line bg-surface px-5">
                  {c.sections.map((section, si) => (
                    <AccordionItem key={section.id} value={section.id}>
                      <AccordionTrigger meta={`${section.lessons.length} ${c.lessonsWord}`}>
                        <span className="num me-2 text-fg-3">{si + 1}.</span>
                        {section.title}
                      </AccordionTrigger>
                      <AccordionPanel>
                        <ul className="flex flex-col">
                          {section.lessons.map((lesson) => (
                            <li key={lesson.id} className="flex min-h-11 items-center gap-3 text-base [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-fg-3">
                              {kindIcon(lesson.kind)}
                              <span className="min-w-0 flex-1 text-fg">{lesson.title}</span>
                              {lesson.free ? <Badge tone="success">{c.free}</Badge> : <Lock aria-hidden />}
                              <span className="num w-12 text-end text-sm text-fg-3">{lesson.minutes}:00</span>
                            </li>
                          ))}
                        </ul>
                      </AccordionPanel>
                    </AccordionItem>
                  ))}
                </Accordion>
              </Section>

              <Section title={c.instructorTitle}>
                <div className="flex items-start gap-4">
                  <Avatar name={all.instructor.name} size="lg" />
                  <div className="flex flex-col gap-1">
                    <p className="text-md font-semibold text-fg">{all.instructor.name}</p>
                    <p className="text-sm text-fg-3">{all.instructor.role}</p>
                    <p className="mt-2 max-w-prose text-base text-fg-2">{all.instructor.quote}</p>
                  </div>
                </div>
              </Section>
            </div>
            <aside className="sticky top-[calc(var(--header-h)+1.5rem)] hidden lg:block">
              <BuyCard locale={locale} />
            </aside>
          </div>
        </Container>
      </main>
      <SitePublicFooter locale={locale} />
    </div>
  );
}
