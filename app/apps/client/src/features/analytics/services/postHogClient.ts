import type { PostHog } from 'posthog-js/dist/module.slim.js'

/**
 * PostHog's code (about 500 KB) loads on first need, never in a page's
 * first download: posthog.ts asks for it when usage data is on. Errors and
 * events reported while it loads wait for it, the first MAX_WAITING of
 * them, and go only if usage data is still on once it starts. With usage
 * data off or not known yet, nothing waits: it is dropped, as posthog-js
 * drops a capture made before `init`.
 */
const MAX_WAITING = 50

let loading: Promise<PostHog> | undefined
let started: PostHog | null = null
let consented = false
const waiting: ((posthog: PostHog) => void)[] = []

const loadModule = () => import('./postHogModule')

/** PostHog's module, loaded once. */
export function loadPostHog(): Promise<PostHog> {
  loading ??= loadModule().then((module) => module.default)
  return loading
}

/** The only extensions PostHog starts with (postHogModule.ts). */
export const loadPostHogExtensions = () =>
  loadModule().then((module) => module.POSTHOG_EXTENSIONS)

/** Calls `use` with PostHog's module once loaded, when it is loading at all. */
export function whenPostHogLoaded(use: (posthog: PostHog) => void): void {
  void loading?.then(use)
}

/** The install's choice as this window last heard it (posthog.ts). */
export function setPostHogConsent(enabled: boolean): void {
  consented = enabled
  if (!enabled) waiting.length = 0
}

export const postHogConsented = (): boolean => consented

/** PostHog once started (posthog.ts), else null. */
export const startedPostHog = (): PostHog | null => started

/** Calls `use` with PostHog while usage data is on: now, or once started. */
export function withPostHog(use: (posthog: PostHog) => void): void {
  if (!consented) return
  if (started) use(started)
  else if (waiting.length < MAX_WAITING) waiting.push(use)
}

/** PostHog is started: what waited for it is sent, if usage data is on. */
export function postHogStarted(posthog: PostHog): void {
  started = posthog
  const ready = waiting.splice(0)
  if (!consented) return
  for (const use of ready) use(posthog)
}
