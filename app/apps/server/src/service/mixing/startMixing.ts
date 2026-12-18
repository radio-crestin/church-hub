import { watchOperator } from './changes/watchOperator'
import { connectConsole } from './console/consoleConnection'
import { mixingLogger } from './logger'
import { restoreRoutingOnConnect } from './measure/routing/restoreRoutingOnConnect'
import { followConnection } from './meters/followConnection'
import { getSavedConsole } from './savedConsole'
import { backupOnConnect } from './scenes/backupOnConnect'

/**
 * At start-up: watches for the operator's moves on the console, streams the
 * watched meters across reconnects, backs up each saved console and puts
 * back the test routing an interrupted measurement left on it as it
 * connects, and connects this computer's console again, if one was chosen.
 */
export async function startMixing(): Promise<void> {
  watchOperator()
  followConnection()
  backupOnConnect()
  restoreRoutingOnConnect()
  const saved = getSavedConsole()
  if (!saved) return
  mixingLogger.info('Connecting the saved mixer', saved)
  await connectConsole(saved)
}
