import { watchOperator } from './changes/watchOperator'
import { connectConsole } from './console/consoleConnection'
import { mixingLogger } from './logger'
import { followConnection } from './meters/followConnection'
import { getSavedConsole } from './savedConsole'

/**
 * At start-up: watches for the operator's moves on the console, streams the
 * watched meters across reconnects, and connects
 * this computer's console again, if one was chosen.
 */
export async function startMixing(): Promise<void> {
  watchOperator()
  followConnection()
  const saved = getSavedConsole()
  if (!saved) return
  mixingLogger.info('Connecting the saved mixer', saved)
  await connectConsole(saved)
}
