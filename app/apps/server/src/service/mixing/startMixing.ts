import { watchOperator } from './changes/watchOperator'
import { connectConsole } from './console/consoleConnection'
import { runSlotsOnConnect } from './hostfx/chain/runSlotsOnConnect'
import { watchEngineEvents } from './hostfx/engine/watchEngineEvents'
import { mixingLogger } from './logger'
import { restoreRoutingOnConnect } from './measure/routing/restoreRoutingOnConnect'
import { followConnection } from './meters/followConnection'
import { interruptStaleRecordings } from './recordings/interruptStaleRecordings'
import { watchPlaybackEvents } from './recordings/playback/watchPlaybackEvents'
import { watchRecordingEvents } from './recordings/recorder/watchRecordingEvents'
import { getSavedConsole } from './savedConsole'
import { backupOnConnect } from './scenes/backupOnConnect'

/**
 * At start-up: watches for the operator's moves on the console, streams the
 * watched meters across reconnects, follows the recordings and playback the
 * audio process runs (marking those left running interrupted), follows the
 * Host FX engine's events, backs up each saved console, puts back the test
 * routing an interrupted measurement left on it and runs its effect chains
 * as it connects, and connects this computer's console again, if one was chosen.
 */
export async function startMixing(): Promise<void> {
  watchOperator()
  followConnection()
  interruptStaleRecordings()
  watchRecordingEvents()
  watchPlaybackEvents()
  backupOnConnect()
  watchEngineEvents()
  runSlotsOnConnect()
  restoreRoutingOnConnect()
  const saved = getSavedConsole()
  if (!saved) return
  mixingLogger.info('Connecting the saved mixer', saved)
  await connectConsole(saved)
}
