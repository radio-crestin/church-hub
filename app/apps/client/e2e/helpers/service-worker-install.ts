import { type BrowserContext, expect, type Page } from '@playwright/test'

/**
 * The web app's service worker on a first visit (publicAppBuild.ts,
 * registerServiceWorkerWhenIdle): it installs once the page shows its
 * content, precaches only the app's shell and keeps what the page loaded.
 */

/** sw.js's precache: the page, its icons and manifest, the entry's files. */
export const SHELL =
  /\/(index\.html|[\w-]+\.(png|ico|webmanifest)|assets\/index-[\w-]+\.(js|css))$/

const KEPT_FILES_CACHE = 'app-files'

/** Who fetched which of the app's files: the service worker or the page. */
export class AppFileFetches {
  private readonly byServiceWorker: string[] = []
  private readonly byPage = new Set<string>()

  constructor(context: BrowserContext) {
    context.on('request', (request) => {
      const url = request.url()
      if (!url.includes('/assets/')) return
      if (request.serviceWorker()) this.byServiceWorker.push(url)
      else this.byPage.add(url)
    })
  }

  /** What the service worker downloaded beyond the shell that no page used. */
  aheadOfThePage(): string[] {
    return this.byServiceWorker.filter(
      (url) => !SHELL.test(url) && !this.byPage.has(url),
    )
  }
}

/**
 * Waits for the page's service worker to control it, and checks it was
 * registered only after the page marked its content (markStep).
 */
export async function expectInstalledAfterContent(page: Page): Promise<void> {
  const marks = await page.waitForFunction(
    () => {
      const at = (name: string) =>
        performance.getEntriesByName(name)[0]?.startTime ?? -1
      const registered = at('church-hub:sw-registered')
      return registered >= 0
        ? { content: at('church-hub:content'), registered }
        : null
    },
    null,
    { timeout: 60_000 },
  )
  const { content, registered } = (await marks.jsonValue()) as {
    content: number
    registered: number
  }
  expect(content).toBeGreaterThanOrEqual(0)
  expect(registered).toBeGreaterThan(content)
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
}

/** The app's files (not the shell) the page loaded, and those kept offline. */
async function loadedAndKept(page: Page) {
  return page.evaluate(async (cacheName) => {
    const kept = await (await caches.open(cacheName)).keys()
    const loaded = performance
      .getEntriesByType('resource')
      .map((entry) => entry.name)
      .filter((url) => new URL(url).pathname.startsWith('/assets/'))
    return { loaded, kept: kept.map((request) => request.url) }
  }, KEPT_FILES_CACHE)
}

/**
 * Waits until the service worker keeps every app file the page loaded,
 * but the seed fixtures (`.gz`), which the browser server keeps itself.
 */
export async function expectLoadedFilesKept(page: Page): Promise<void> {
  await expect
    .poll(
      async () => {
        const { loaded, kept } = await loadedAndKept(page)
        return loaded.filter(
          (url) =>
            !SHELL.test(url) && !url.endsWith('.gz') && !kept.includes(url),
        )
      },
      { timeout: 30_000 },
    )
    .toEqual([])
}
