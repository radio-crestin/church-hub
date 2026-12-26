import type { Page } from '@playwright/test'

import type { HubRelease } from '../../src/features/release-notes/service/readHubReleases'

const HUB_NOTES = 'https://hub.radiocrestin.ro/cdn/releases/notes.json'

/** The hub's versions and notes, stood in; null: the hub can't be reached. */
export async function routeHubReleases(
  page: Page,
  releases: (Pick<HubRelease, 'tag' | 'notes'> & Partial<HubRelease>)[] | null,
) {
  await page.unroute(HUB_NOTES)
  await page.route(HUB_NOTES, (route) =>
    releases
      ? route.fulfill({
          json: {
            latest: releases.find(({ prerelease }) => !prerelease)?.tag ?? null,
            releases: releases.map((release) => ({
              prerelease: false,
              publishedAt: '2026-12-26T10:00:00Z',
              ...release,
            })),
          },
        })
      : route.abort('internetdisconnected'),
  )
}
