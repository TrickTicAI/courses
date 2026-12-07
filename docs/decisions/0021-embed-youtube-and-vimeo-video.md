# 0021 Embed YouTube and Vimeo video

Status: Accepted, 2026-12-01. Supersedes [0008](0008-use-video-provider-abstraction.md).

Update: later releases added uploaded video (converted to HLS on the school's
server and played through short-lived signed links) and Bunny Stream, Mux and
Cloudflare Stream through the `VideoProvider` seam described below. YouTube and
Vimeo links remain supported.

## Context

Hosting and protecting video files is costly and complex. Most small schools
already publish on YouTube or Vimeo.

## Decision

Lesson video blocks accept YouTube and Vimeo links only. The server stores the
canonical player address (YouTube's privacy-enhanced domain). The player loads
only when the learner presses play, and progress comes from the providers'
documented iframe messages. `VideoProvider` in `modules/courses/web/content`
is the seam for adding a protected-video provider later.

## Consequences

- No video files are stored or served by the school.
- Videos are as protected as the provider's privacy settings make them; the
  first release has no protected video hosting.
