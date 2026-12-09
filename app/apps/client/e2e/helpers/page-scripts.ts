import type { BrowserContext, Page } from '@playwright/test'

/** The scripts a page downloaded so far (Resource Timing): paths and bytes. */
export async function scriptsLoaded(
  page: Page,
): Promise<{ paths: string[]; bytes: number }> {
  return page.evaluate(() => {
    const scripts = performance
      .getEntriesByType('resource')
      .filter((entry) => new URL(entry.name).pathname.endsWith('.js'))
    return {
      paths: scripts.map((entry) => new URL(entry.name).pathname),
      bytes: scripts.reduce(
        (sum, entry) =>
          sum + (entry as PerformanceResourceTiming).decodedBodySize,
        0,
      ),
    }
  })
}

/** posthog.com or one of its subdomains (`eu.i.posthog.com`). */
function isPostHogHost(hostname: string): boolean {
  return hostname === 'posthog.com' || hostname.endsWith('.posthog.com')
}

/** Every request of a context to PostHog's servers. */
export function postHogRequests(context: BrowserContext): string[] {
  const sent: string[] = []
  context.on('request', (request) => {
    if (isPostHogHost(new URL(request.url()).hostname)) {
      sent.push(request.url())
    }
  })
  return sent
}
