import { setTimeout as sleep } from 'node:timers/promises'
import type { Bindings } from '../../types'
import { Attempts } from './Attempts'
import { copySongSources } from './copySongSources'
import { copyVersions } from './copyVersions'
import { FileCopier } from './FileCopier'
import { GithubLimitError } from './github/readGithub'
import type { ReleaseSettings } from './releaseSettings'
import { createReleaseStore } from './releaseStore'
import { buildSiteSongs } from './songSite/buildSiteSongs'
import { tidyFiles } from './tidyFiles'

const HOUR_MS = 60 * 60 * 1000

/**
 * Keeps the hub's copies of the app's releases and song sources up to date,
 * one thing at a time, for as long as the hub runs. Only this asks GitHub or
 * the song site for anything, on its own clock: no visitor can make it.
 */
export async function runReleasesJob(settings: ReleaseSettings, env: Bindings): Promise<never> {
  const store = createReleaseStore(env)
  const copier = new FileCopier(settings, store)
  const { everyMs } = settings.songSite
  const site = new Attempts(Math.min(HOUR_MS, everyMs), 24 * HOUR_MS)
  let githubFrom = 0
  let songsFrom = 0

  /** One step: when it fails it is logged, and the next round tries again. */
  const step = async (what: string, work: () => Promise<void>) => {
    try {
      await work()
    } catch (error) {
      if (error instanceof GithubLimitError) githubFrom = error.retryAt
      console.error(`[releases] ${what}: ${(error as Error).message}`)
    }
  }

  for (;;) {
    if (Date.now() >= githubFrom) {
      await step('versions', async () => {
        await copier.refresh()
        await copyVersions(settings, store, copier)
      })
    }
    if (Date.now() >= Math.max(githubFrom, songsFrom)) {
      await step('song sources', async () => {
        if (await copySongSources(settings, store, copier)) songsFrom = Date.now() + settings.songsEveryMs
      })
    }
    await step('cantaricrestine.ro', async () => {
      const { songSiteBuiltAt } = await store.update((state) => state)
      if (Date.now() - songSiteBuiltAt < everyMs || site.isWaiting('songs')) return
      await site.try('songs', () => buildSiteSongs(settings, store))
    })
    await step('unused files', () => tidyFiles(store))
    await sleep(settings.checkEveryMs)
  }
}
