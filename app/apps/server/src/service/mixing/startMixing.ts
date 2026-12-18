import { watchOperator } from './changes/watchOperator'
import { connectConsole } from './console/consoleConnection'
import { mixingLogger } from './logger'
import { restoreRoutingOnConnect } from './measure/routing/restoreRoutingOnConnect'
import { followConnection } from './meters/followConnection'
import { watchPlaybookChecks } from './playbooks/checks/watchPlaybookChecks'
import { stopSessionRuns } from './playbooks/runs/stopSessionRuns'
import { interruptStaleRecordings } from './recordings/interruptStaleRecordings'
import { watchPlaybackEvents } from './recordings/playback/watchPlaybackEvents'
import { watchRecordingEvents } from './recordings/recorder/watchRecordingEvents'
import { getSavedConsole } from './savedConsole'
import { backupOnConnect } from './scenes/backupOnConnect'

/**
 * At start-up: watches for the operator's moves on the console, streams the
 * watched meters across reconnects, follows the recordings and playback the
 * audio process runs (marking those left running interrupted), ticks the
 * playbook steps the app's state shows done, backs up each
 * saved console and puts back the test routing an interrupted measurement
 * left on it as it connects, and connects this computer's console again, if
 * one was chosen.
 */
export async function startMixing(): Promise<void> {
  watchOperator()
  followConnection()
  interruptStaleRecordings()
  watchRecordingEvents()
  watchPlaybackEvents()
  watchPlaybookChecks()
  stopSessionRuns()
  backupOnConnect()
  restoreRoutingOnConnect()
  const saved = getSavedConsole()
  if (!saved) return
  mixingLogger.info('Connecting the saved mixer', saved)
  await connectConsole(saved)
}
