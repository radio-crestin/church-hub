import {
  hasDatabaseFile,
  openStorage,
  saveToFile,
  useDatabaseFile,
} from './database'
import { joinChurchDatabase } from './joinChurchDatabase'
import type { BootStep, StartMessage } from './protocol'
import { sessionToken } from './sessionToken'
import {
  loadFixtures,
  prefetchFixtures,
  unloadFixtures,
} from './shims/readFixtureFile'
import { initializeDatabase } from '../../../../../server/src/db'
import { rebuildStaleSearchIndexes } from '../../../../../server/src/db/rebuildStaleSearchIndexes'
import { stopStalePresentation } from '../../../../../server/src/service/live-sync'
import { stopPresentation } from '../../../../../server/src/service/presentation'
import { updateCloudIdentity } from '../../../../../server/src/service/sync/cloud/cloudIdentityStore'
import { startSyncScheduler } from '../../../../../server/src/service/sync/scheduler'
import { setBootReady } from '../../../../../server/src/utils/bootState'

/** The Bibles every database starts with: not synced, the PC's own seed. */
const BIBLE_FIXTURES = ['default-bibles.json', 'default-bible-topics.json']
/** A guest (and the demo) gets the dataset a new PC starts with: songs too. */
const GUEST_FIXTURES = [...BIBLE_FIXTURES, 'default-songs.json']

export const churchDatabaseFile = (churchId: string) => `/church-${churchId}.db`

/** Downloads what a church's first start reads (its seed fixtures) ahead of it. */
export const prefetchChurchStart = () => prefetchFixtures(BIBLE_FIXTURES)

function databaseFile(start: StartMessage): string {
  return start.mode === 'church'
    ? churchDatabaseFile(start.church.churchId)
    : '/guest.db'
}

/**
 * Starts the server's database in this browser: opens it from OPFS, or on
 * a first start builds it in memory (the seeds, and a joined church's first
 * sync) and saves it to OPFS in one go. A church then syncs on the server's
 * own schedule. Returns whom the page signs in as.
 */
export async function bootBrowserServer(
  start: StartMessage,
  report: (step: BootStep) => void,
): Promise<{ userToken: string; persistent: boolean }> {
  const storage = await openStorage(start.mode !== 'demo')
  const file = databaseFile(start)

  if (hasDatabaseFile(storage, file)) {
    useDatabaseFile(storage, file)
    await initializeDatabase()
    if (start.mode === 'church') {
      // Joined again with a new link: its token from now on.
      await updateCloudIdentity({
        serverToken: start.church.token,
        deviceId: start.church.deviceId,
      })
    }
  } else {
    useDatabaseFile(storage, null)
    report('download')
    await loadFixtures(
      start.mode === 'church' ? BIBLE_FIXTURES : GUEST_FIXTURES,
    )
    report('seed')
    await initializeDatabase()
    unloadFixtures()
    if (start.mode === 'church') {
      report('sync')
      await joinChurchDatabase(start.church)
    }
    report('search')
    rebuildStaleSearchIndexes()
    report('save')
    await saveToFile(storage, file)
  }

  rebuildStaleSearchIndexes()
  // A church's slide outlives a reload: the live stream brings it up to date.
  if (start.mode === 'church') stopStalePresentation()
  else stopPresentation()
  if (start.mode === 'church') startSyncScheduler()
  setBootReady()
  return {
    userToken: sessionToken(
      start.mode === 'church' ? start.church.userId : null,
    ),
    persistent: storage.pool !== null,
  }
}
