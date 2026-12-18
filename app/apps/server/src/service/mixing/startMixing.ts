import { watchOperator } from './changes/watchOperator'
import { connectConsole } from './console/consoleConnection'
import { runSlotsOnConnect } from './hostfx/chain/runSlotsOnConnect'
import { watchEngineEvents } from './hostfx/engine/watchEngineEvents'
import { mixingLogger } from './logger'
import { followConnection } from './meters/followConnection'
import { getSavedConsole } from './savedConsole'
import { backupOnConnect } from './scenes/backupOnConnect'

/**
 * At start-up: watches for the operator's moves on the console, streams the
 * watched meters across reconnects, backs up each saved console as it
 * connects, follows the Host FX engine's events and runs each console's
 * effect chains as it connects, and connects this computer's console again, if one was chosen.
 */
export async function startMixing(): Promise<void> {
  watchOperator()
  followConnection()
  backupOnConnect()
  watchEngineEvents()
  runSlotsOnConnect()
  const saved = getSavedConsole()
  if (!saved) return
  mixingLogger.info('Connecting the saved mixer', saved)
  await connectConsole(saved)
}
