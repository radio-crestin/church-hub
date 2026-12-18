import { watchOperator } from './changes/watchOperator'
import { connectConsole } from './console/consoleConnection'
import { startSavedEngineSlots } from './hostfx/chain/startSavedEngineSlots'
import { watchEngineEvents } from './hostfx/engine/watchEngineEvents'
import { mixingLogger } from './logger'
import { followConnection } from './meters/followConnection'
import { getSavedConsole } from './savedConsole'
import { backupOnConnect } from './scenes/backupOnConnect'

/**
 * At start-up: watches for the operator's moves on the console, streams the
 * watched meters across reconnects, backs up each saved console as it
 * connects, follows the Host FX engine's events and runs the saved effect
 * chains again, and connects this computer's console again, if one was chosen.
 */
export async function startMixing(): Promise<void> {
  watchOperator()
  followConnection()
  backupOnConnect()
  watchEngineEvents()
  startSavedEngineSlots().catch((error) =>
    mixingLogger.error('Host FX: the saved effect chains did not start', {
      error: String(error),
    }),
  )
  const saved = getSavedConsole()
  if (!saved) return
  mixingLogger.info('Connecting the saved mixer', saved)
  await connectConsole(saved)
}
