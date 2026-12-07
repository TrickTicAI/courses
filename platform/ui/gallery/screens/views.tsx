'use client';

import type { Locale } from '../lib/locales';
import { HydrationMark } from '../lib/hydration-mark';
import type { DirectionName, Frame, Screen } from '../lib/routes';
import { HomeScreen } from './home';
import { CourseScreen } from './course';
import { LessonScreen } from './lesson';
import { AdminCourseEditScreen, AdminCoursesScreen } from './admin';
import { AdminFrame, ErrorFrame, LearnerFrame, NotFoundFrame, PublicFrame, SignInFrame, WizardFrame } from './frames';

export function ScreenView({ locale, screen }: { locale: Locale; screen: Screen }) {
  return (
    <>
      <ScreenSwitch locale={locale} screen={screen} />
      <HydrationMark />
    </>
  );
}

function ScreenSwitch({ locale, screen }: { locale: Locale; screen: Screen }) {
  switch (screen) {
    case 'home':
      return <HomeScreen locale={locale} />;
    case 'course':
      return <CourseScreen locale={locale} />;
    case 'lesson':
      return <LessonScreen locale={locale} />;
    case 'admin-courses':
      return <AdminCoursesScreen locale={locale} />;
    case 'admin-course-edit':
      return <AdminCourseEditScreen locale={locale} />;
  }
}

export function FrameView({ locale, frame }: { locale: Locale; frame: Frame }) {
  return (
    <>
      <FrameSwitch locale={locale} frame={frame} />
      <HydrationMark />
    </>
  );
}

function FrameSwitch({ locale, frame }: { locale: Locale; frame: Frame }) {
  switch (frame) {
    case 'public':
      return <PublicFrame locale={locale} />;
    case 'learner':
      return <LearnerFrame locale={locale} />;
    case 'admin':
      return <AdminFrame locale={locale} />;
    case 'wizard':
      return <WizardFrame locale={locale} />;
    case 'sign-in':
      return <SignInFrame locale={locale} />;
    case 'error':
      return <ErrorFrame locale={locale} />;
    case 'not-found':
      return <NotFoundFrame locale={locale} />;
  }
}

export function DirectionView({ locale, direction, screen }: { locale: Locale; direction: DirectionName; screen: 'home' | 'course' }) {
  return (
    <>
      {screen === 'home' ? <HomeScreen locale={locale} variant={direction} /> : <CourseScreen locale={locale} />}
      <HydrationMark />
    </>
  );
}
