'use client';

import * as React from 'react';
import { ArrowRight, Play, Star } from 'lucide-react';
import {
  Accordion,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
  Avatar,
  Badge,
  Card,
  Container,
  Cover,
  LinkButton,
  Progress,
  Section,
  UiLink,
  art,
  cn,
} from '@platform/ui';
import type { Locale } from '../lib/locales';
import { SitePublicFooter, SitePublicHeader, href } from '../lib/frame-data';
import { content, type CourseSummary } from '../content/school';

export type Variant = 'daylight' | 'editorial' | 'clay';

function CourseCard({ course, locale, variant }: { course: CourseSummary; locale: Locale; variant: Variant }) {
  const c = content[locale];
  return (
    <Card interactive className={cn('overflow-hidden', variant === 'clay' && 'border-0 bg-brand-soft')}>
      <Cover art={art[course.art]} className={cn(variant === 'clay' && 'bg-transparent')} />
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-center gap-2">
          <Badge tone={course.price === c.course.free ? 'success' : 'neutral'}>{course.level}</Badge>
        </div>
        <div className="flex flex-col gap-1">
          <h3 className="text-lg font-semibold text-fg">
            <UiLink href={href(locale, 'screens/course')} className="outline-none after:absolute after:inset-0">
              {course.title}
            </UiLink>
          </h3>
          <p className="text-base text-fg-2">{course.subtitle}</p>
        </div>
        <div className="mt-auto flex items-center justify-between gap-3 pt-2 text-sm text-fg-3">
          <span className="num">
            {course.lessons} {c.course.lessonsWord} · {course.hours}
          </span>
          <span className="num text-md font-semibold text-fg">{course.price}</span>
        </div>
      </div>
    </Card>
  );
}

function Hero({ locale, variant }: { locale: Locale; variant: Variant }) {
  const c = content[locale];
  const course = c.courses[0]!;
  if (variant === 'editorial') {
    return (
      <section className="border-b border-line">
        <Container size="prose" className="flex flex-col items-center gap-6 py-20 text-center sm:py-28">
          <p className="text-sm font-medium tracking-wide text-brand-text">{c.hero.eyebrow}</p>
          <h1 className="text-3xl font-semibold tracking-tight text-fg sm:text-[3.5rem] sm:leading-[1.1]">{c.hero.title}</h1>
          <p className="max-w-xl text-md text-fg-2">{c.hero.text}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <LinkButton variant="primary" size="lg" href={href(locale, 'screens/course')}>
              {c.hero.primary}
            </LinkButton>
            <LinkButton variant="ghost" size="lg" href={href(locale, 'screens/lesson')}>
              {c.hero.secondary}
            </LinkButton>
          </div>
        </Container>
      </section>
    );
  }
  if (variant === 'clay') {
    return (
      <Container className="pt-6">
        <section className="relative isolate overflow-hidden rounded-2xl bg-brand px-6 py-12 text-on-brand sm:px-12 sm:py-16">
          <span aria-hidden className="absolute -end-20 -top-24 -z-10 size-96 rounded-full bg-brand-hover" />
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <div className="flex flex-col gap-5">
              <span className="w-fit text-sm font-medium">{c.hero.eyebrow}</span>
              <h1 className="text-3xl font-semibold tracking-tight">{c.hero.title}</h1>
              <p className="text-md">{c.hero.text}</p>
              <div className="flex flex-wrap gap-3">
                <LinkButton variant="inverse" size="lg" href={href(locale, 'screens/course')} art={art.book}>
                  {c.hero.primary}
                </LinkButton>
              </div>
            </div>
            <div className="relative grid grid-cols-3 place-items-center gap-4">
              {(['video', 'cap', 'certificate', 'quiz', 'branding', 'book'] as const).map((name, i) => (
                <img key={name} src={art[name]} alt="" aria-hidden className="size-24 animate-float object-contain sm:size-32" style={{ animationDelay: `${i * 0.4}s` }} />
              ))}
            </div>
          </div>
        </section>
      </Container>
    );
  }
  return (
    <Container className="grid items-center gap-12 py-12 sm:py-16 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:py-20">
      <div className="flex flex-col items-start gap-6">
        <Badge tone="brand" dot>
          {c.hero.eyebrow}
        </Badge>
        <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">{c.hero.title}</h1>
        <p className="max-w-xl text-md text-fg-2">{c.hero.text}</p>
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <LinkButton variant="primary" size="lg" href={href(locale, 'screens/course')} art={art.book}>
            {c.hero.primary}
          </LinkButton>
          <LinkButton variant="secondary" size="lg" href={href(locale, 'screens/lesson')}>
            <Play aria-hidden className="fill-current" />
            {c.hero.secondary}
          </LinkButton>
        </div>
        <div className="flex items-center gap-3 text-sm text-fg-2">
          <div className="flex -space-x-1.5 rtl:space-x-reverse">
            {['Noa Bar', 'Eli Sade', 'Rina Tal', 'Omer Gal'].map((n) => (
              <Avatar key={n} name={n} size="sm" className="ring-2 ring-canvas" />
            ))}
          </div>
          <span className="inline-flex items-center gap-1.5">
            <Star aria-hidden className="size-4 fill-current text-warning" />
            {c.hero.proof}
          </span>
        </div>
      </div>
      <div className="relative">
        <div aria-hidden className="absolute inset-x-[8%] inset-y-[6%] -z-10 rounded-2xl bg-brand-wash" />
        <img src={art.quiz} alt="" aria-hidden className="absolute -start-2 top-2 size-20 animate-float object-contain sm:size-24" />
        <img src={art.certificate} alt="" aria-hidden className="absolute -end-1 bottom-6 size-20 animate-float object-contain [animation-delay:1.2s] sm:size-24" />
        <img src={art.cap} alt="" aria-hidden className="absolute end-6 -top-4 size-16 animate-float object-contain [animation-delay:2.1s] sm:size-20" />
        <Card className="mx-auto w-[min(100%,24rem)] overflow-hidden shadow-float">
          <Cover art={art[course.art]} />
          <div className="flex flex-col gap-4 p-5">
            <div className="flex flex-col gap-1">
              <p className="text-sm text-fg-3">{course.level}</p>
              <p className="text-lg font-semibold text-fg">{course.title}</p>
            </div>
            <Progress value={course.progress ?? 0} label={c.lesson.progress} showValue size="sm" />
          </div>
        </Card>
      </div>
    </Container>
  );
}

export function HomeScreen({ locale, variant = 'daylight' }: { locale: Locale; variant?: Variant }) {
  const c = content[locale];
  const published = c.courses.filter((course) => course.status === 'published');
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <SitePublicHeader locale={locale} />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <Hero locale={locale} variant={variant} />

        <Container className="flex flex-col gap-20 py-12 sm:py-16">
          <Section
            title={c.coursesTitle}
            description={c.coursesText}
            action={
              <LinkButton variant="ghost" size="sm" href={href(locale, 'screens/course')}>
                {c.viewAll}
                <ArrowRight aria-hidden className="icon-dir" />
              </LinkButton>
            }
          >
            {variant === 'editorial' ? (
              <ul className="flex flex-col border-t border-line">
                {published.map((course) => (
                  <li key={course.slug} className="relative flex items-baseline gap-6 border-b border-line py-6 hover:bg-surface-2/60">
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <h3 className="font-heading text-xl font-semibold">
                        <UiLink href={href(locale, 'screens/course')} className="after:absolute after:inset-0">
                          {course.title}
                        </UiLink>
                      </h3>
                      <p className="text-base text-fg-2">{course.subtitle}</p>
                    </div>
                    <span className="num hidden text-sm text-fg-3 sm:block">
                      {course.lessons} {c.course.lessonsWord}
                    </span>
                    <span className="num text-md font-semibold">{course.price}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {published.map((course) => (
                  <div key={course.slug} className="relative flex *:w-full">
                    <CourseCard course={course} locale={locale} variant={variant} />
                  </div>
                ))}
              </div>
            )}
          </Section>

          <Section title={c.featuresTitle}>
            <div className="grid gap-6 md:grid-cols-3">
              {c.features.map((f, i) =>
                variant === 'editorial' ? (
                  <div key={f.title} className="flex flex-col gap-2 border-t-2 border-fg pt-4">
                    <span className="num font-heading text-2xl text-brand-text">0{i + 1}</span>
                    <h3 className="text-lg font-semibold">{f.title}</h3>
                    <p className="text-base text-fg-2">{f.text}</p>
                  </div>
                ) : (
                  <div
                    key={f.title}
                    className={cn('flex flex-col gap-2 rounded-lg border border-line bg-surface p-5', variant === 'clay' && 'border-0 bg-surface-2 p-7')}
                  >
                    <div className="flex items-center gap-3">
                      <img src={art[f.art]} alt="" aria-hidden className={cn('object-contain', variant === 'clay' ? 'size-16' : 'size-12')} />
                      <h3 className="text-lg font-semibold text-fg">{f.title}</h3>
                    </div>
                    <p className="text-base text-fg-2">{f.text}</p>
                  </div>
                ),
              )}
            </div>
          </Section>

          <section id="about" aria-label={c.instructor.name} className="grid items-center gap-8 rounded-2xl bg-surface p-8 sm:p-12 md:grid-cols-[auto_minmax(0,1fr)]">
            <Avatar name={c.instructor.name} size="lg" className="size-24 text-2xl" />
            <figure className="flex flex-col gap-4">
              <blockquote className="font-heading text-xl font-medium text-fg sm:text-2xl">“{c.instructor.quote}”</blockquote>
              <figcaption className="text-base text-fg-2">
                <span className="font-medium text-fg">{c.instructor.name}</span> · {c.instructor.role}
              </figcaption>
            </figure>
          </section>

          <Section id="questions" title={c.faqTitle} className="mx-auto w-full max-w-prose">
            <Accordion defaultValue={[0]}>
              {c.faq.map((item, i) => (
                <AccordionItem key={item.q} value={i}>
                  <AccordionTrigger>{item.q}</AccordionTrigger>
                  <AccordionPanel>{item.a}</AccordionPanel>
                </AccordionItem>
              ))}
            </Accordion>
          </Section>

          <section className="relative isolate flex flex-col items-center gap-5 overflow-hidden rounded-2xl bg-brand px-6 py-14 text-center text-on-brand">
            <span aria-hidden className="absolute -start-16 -bottom-24 -z-10 size-72 rounded-full bg-brand-hover" />
            <img src={art.launch} alt="" aria-hidden className="size-20 animate-float object-contain" />
            <h2 className="text-xl font-semibold sm:text-2xl">{c.ctaTitle}</h2>
            <p className="text-md">{c.ctaText}</p>
            <LinkButton variant="inverse" size="lg" href={href(locale, 'screens/lesson')}>
              {c.hero.secondary}
            </LinkButton>
          </section>
        </Container>
      </main>
      <SitePublicFooter locale={locale} />
    </div>
  );
}
