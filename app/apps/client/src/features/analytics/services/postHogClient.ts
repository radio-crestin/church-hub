import type { PostHog } from 'posthog-js'

/**
 * PostHog's code (about 500 KB) loads on first need, never in a page's
 * first download: posthog.ts asks for it when PostHog starts. Errors and
 * events reported before then wait for it (a capture before `init` is
 * dropped by posthog-js), the first MAX_WAITING of them.
 */
const MAX_WAITING = 50

let loading: Promise<PostHog> | undefined
let started: PostHog | null = null
const waiting: ((posthog: PostHog) => void)[] = []

/** PostHog's module, loaded once. */
export function loadPostHog(): Promise<PostHog> {
  loading ??= import('posthog-js').then((module) => module.default)
  return loading
}

/** Calls `use` with PostHog's module once loaded, when it is loading at all. */
export function whenPostHogLoaded(use: (posthog: PostHog) => void): void {
  void loading?.then(use)
}

/** PostHog once started (posthog.ts), else null. */
export const startedPostHog = (): PostHog | null => started

/** Calls `use` with PostHog once it is started: now, or when it starts. */
export function withPostHog(use: (posthog: PostHog) => void): void {
  if (started) use(started)
  else if (waiting.length < MAX_WAITING) waiting.push(use)
}

/** PostHog is started: what waited for it is sent. */
export function postHogStarted(posthog: PostHog): void {
  started = posthog
  for (const use of waiting.splice(0)) use(posthog)
}
