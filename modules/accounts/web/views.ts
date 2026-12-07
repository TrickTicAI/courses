/** The invitation list's saved views (read on the server and drawn in the browser). */
export const invitationViews = ['all', 'waiting', 'accepted', 'ended'] as const;
export type InvitationView = (typeof invitationViews)[number];
