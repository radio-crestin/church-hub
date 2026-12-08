import { createLogger } from '~/utils/logger'

const logger = createLogger('public-app')

/** Resolves once a service worker controls this page. */
function whenControlled(): Promise<void> {
  if (navigator.serviceWorker.controller) return Promise.resolve()
  return new Promise((resolve) =>
    navigator.serviceWorker.addEventListener(
      'controllerchange',
      () => resolve(),
      { once: true },
    ),
  )
}

/** The app's own files (`<base>assets/…`) this page has loaded so far. */
function loadedAppFiles(): string[] {
  const assets = new URL(
    `${import.meta.env.BASE_URL}assets/`,
    window.location.origin,
  ).href
  return performance
    .getEntriesByType('resource')
    .map((entry) => entry.name)
    .filter((url) => url.startsWith(assets))
}

/**
 * Hands the service worker, once it controls the page, the app's files
 * this page loaded before it was installed: fetched again through it, from
 * the browser's cache (no download), it keeps them (runtimeCaching), so
 * the page opens offline from now on.
 */
export async function keepLoadedAppFiles(): Promise<void> {
  await whenControlled()
  const fetched = await Promise.allSettled(
    loadedAppFiles().map((url) => fetch(url)),
  )
  const failed = fetched.filter((result) => result.status === 'rejected')
  if (failed.length > 0) {
    logger.warn(`Could not keep ${failed.length} of the app's files offline`)
  }
}
