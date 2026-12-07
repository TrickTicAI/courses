export const permissions = ['read', 'content', 'people', 'selling', 'settings'] as const;
export type Permission = (typeof permissions)[number];
