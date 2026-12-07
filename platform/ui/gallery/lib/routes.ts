export const SCREENS = ['home', 'course', 'lesson', 'admin-courses', 'admin-course-edit'] as const;
export const FRAMES = ['public', 'learner', 'admin', 'wizard', 'sign-in', 'error', 'not-found'] as const;
export const DIRECTIONS = ['daylight', 'editorial', 'clay'] as const;
export type Screen = (typeof SCREENS)[number];
export type Frame = (typeof FRAMES)[number];
export type DirectionName = (typeof DIRECTIONS)[number];
export const GROUPS = ['actions', 'forms', 'overlays', 'feedback', 'navigation', 'data', 'content', 'brand', 'surfaces'] as const;
export type Group = (typeof GROUPS)[number];
