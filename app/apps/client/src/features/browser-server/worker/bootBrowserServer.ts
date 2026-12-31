import { addDeviceAccount } from './addDeviceAccount'
import {
  hasDatabaseFile,
  openDatabaseFile,
  openStorage,
  type Storage,
  saveToFile,
  useDatabaseFile,
} from './database'
import { BIBLE_TOPICS } from './fillBible'
import { markSongLibraryPending, setSongLibraryWrite } from './fillSongLibrary'
import { joinChurchDatabase, syncChurchDatabase } from './joinChurchDatabase'
import { adoptLegacyDatabase } from './legacyPool'
import type { BootStep, ChurchConnection, StartMessage } from './protocol'
import { dropReseededRows, markChurchRows } from './reseededRows'
import { churchDatabaseFile, databaseKey, poolName } from './serverNames'
import { sessionToken } from './sessionToken'
import {
  isFixtureShipped,
  loadFixtures,
  prefetchFixtures,
  unloadFixtures,
} from './shims/readFixtureFile'
import { FIRST_SONGS, LATER_SONGS } from './songLibraryParts'
import { writeInMemory } from './writeInMemory'
import { initializeDatabase } from '../../../../../server/src/db'
import { rebuildStaleSearchIndexes } from '../../../../../server/src/db/rebuildStaleSearchIndexes'
import { startBackendStatusBroadcast } from '../../../../../server/src/service/backend-status'
import { stopStalePresentation } from '../../../../../server/src/service/live-sync'
import { stopPresentation } from '../../../../../server/src/service/presentation'
import {
  getCloudIdentity,
  updateCloudIdentity,
} from '../../../../../server/src/service/sync/cloud/cloudIdentityStore'
import { setFirstReadApply } from '../../../../../server/src/service/sync/cloud/round/syncRound'
import { startSyncScheduler } from '../../../../../server/src/service/sync/scheduler'
import { updateDeviceName } from '../../../../../server/src/service/sync/syncStateStore'
import { setBootReady } from '../../../../../server/src/utils/bootState'

/**
 * A guest (and the demo) opens on the songs its first screens show, carried
 * in this worker's script (no download); the rest of the library a new PC
 * starts with, and the Bible, fill in after (fillLibrary).
 */
const GUEST_FIXTURES = [FIRST_SONGS]

/**
 * Downloads what a church's first start reads (its seed fixtures) ahead of
 * it; its Bibles are its own, read once it is known (fillBible).
 */
export const prefetchChurchStart = () => prefetchFixtures([BIBLE_TOPICS])

function databaseFile(start: StartMessage): string {
  return start.mode === 'church'
    ? churchDatabaseFile(start.church.churchId)
    : '/guest.db'
}

/**
 * A church whose device's user the service named (a member opening it, a
 * join link) opens before its library arrives: signed in as that user, its
 * pages show while the first sync runs behind them (fillLibrary). One just
 * founded here sends its first library up before it opens; a backend that
 * named no user, its first sync too.
 */
const opensBeforeSync = (church: ChurchConnection) =>
  Boolean(church.account) && !church.founded

/**
 * Signs the kept database in with the device it starts for. Joined again
 * with a new link, or as another of the church's people, it is another
 * device: it reads the church at its own address, whole again and with its
 * own user's rights (a view no head names), whom the page signs in before
 * that read brings their row.
 */
async function signInOnChurch(church: ChurchConnection): Promise<void> {
  const before = await getCloudIdentity()
  const { deviceId, token: serverToken, readUrl, account } = church
  const isAnotherDevice = before?.deviceId !== deviceId
  await updateCloudIdentity({
    serverToken,
    deviceId,
    ...(isAnotherDevice && { readUrl, headEtag: null, readView: '' }),
  })
  if (isAnotherDevice && account) addDeviceAccount(account)
}

/**
 * Starts the server's database in this browser: opens it from OPFS (where
 * a church's reads got to is kept with its rows: it reads only what
 * changed since), or on a first start (or one whose file can't be read)
 * builds it in memory (its schema and seeds, a guest's first songs, the
 * church's identity) and saves it to OPFS in one go. What it still lacks
 * (a church's library, the rest of a guest's songs, the Bible) fills in
 * after the pages show (fillLibrary); a church then syncs on the server's
 * own schedule.
 * Returns whom the page signs in as, and where the database lives.
 */
export async function bootBrowserServer(
  start: StartMessage,
  report: (step: BootStep) => void,
): Promise<{ userToken: string; storage: Storage }> {
  const storage = await openStorage(
    start.mode === 'demo' ? null : poolName(databaseKey(start)),
  )
  const file = databaseFile(start)
  await adoptLegacyDatabase(storage, file)

  const opened = hasDatabaseFile(storage, file)
    ? await openDatabaseFile(storage, file, () =>
        start.mode === 'church' ? markChurchRows() : null,
      )
    : null
  if (opened) {
    // A new PC's seeds are none of the church's: never added, never sent.
    if (opened.before) dropReseededRows(opened.before)
    if (start.mode === 'church') await signInOnChurch(start.church)
  } else {
    useDatabaseFile(storage, null)
    if (start.mode !== 'church') await loadFixtures(GUEST_FIXTURES)
    report('seed')
    await initializeDatabase()
    unloadFixtures()
    if (start.mode === 'church') {
      await joinChurchDatabase(start.church)
      if (!opensBeforeSync(start.church)) {
        report('sync')
        await syncChurchDatabase()
      }
    } else if (isFixtureShipped(LATER_SONGS)) {
      // The phone app ships no library: none to stream in.
      markSongLibraryPending()
    }
    report('search')
    rebuildStaleSearchIndexes()
    // Kept in this browser (OPFS); the demo's lives in memory only.
    if (storage.pool) {
      report('save')
      saveToFile(storage, storage.pool, file)
    }
  }

  rebuildStaleSearchIndexes()
  // A browser has no hostname: its versions are told by whose they are.
  if (start.mode === 'church' && start.church.account) {
    updateDeviceName(start.church.account.user.name)
  }
  // A church's slide outlives a reload: the live stream brings it up to date.
  if (start.mode === 'church') stopStalePresentation()
  // A guest's stops with a new start, not when a tab takes the server over.
  else if (!start.tabs?.takeover) stopPresentation()
  if (start.mode === 'church') {
    // Its library, read the first time behind the pages, is written in memory.
    setFirstReadApply((apply) => writeInMemory(storage, file, apply))
    startBackendStatusBroadcast()
    startSyncScheduler()
  } else {
    // A guest's song library, past its first songs, is written in memory too.
    setSongLibraryWrite((write) => writeInMemory(storage, file, write))
  }
  setBootReady()
  return {
    userToken: sessionToken(
      start.mode === 'church' ? start.church.userId : null,
    ),
    storage,
  }
}
