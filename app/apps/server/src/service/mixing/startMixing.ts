import { watchOperator } from './changes/watchOperator'
import { connectConsole } from './console/consoleConnection'
import { mixingLogger } from './logger'
import { restorePendingRouting } from './measure/routing/restorePendingRouting'
import { followConnection } from './meters/followConnection'
import { getSavedConsole } from './savedConsole'
import { backupOnConnect } from './scenes/backupOnConnect'

/**
 * At start-up: watches for the operator's moves on the console, streams the
 * watched meters across reconnects, backs up each saved console as it
 * connects, and connects this computer's console again, if one was chosen,
 * putting back the test routing a measurement left on it when the server
 * stopped mid-sweep.
 */
export async function startMixing(): Promise<void> {
  watchOperator()
  followConnection()
  backupOnConnect()
  const saved = getSavedConsole()
  if (!saved) return
  mixingLogger.info('Connecting the saved mixer', saved)
  await connectConsole(saved)
  await restorePendingRouting().catch((error: unknown) =>
    mixingLogger.error('Putting back a measurement routing failed', {
      error: String(error),
    }),
  )
}
