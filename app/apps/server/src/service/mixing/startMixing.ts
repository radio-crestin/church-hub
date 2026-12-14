import { watchOperator } from './changes/watchOperator'
import { connectConsole } from './console/consoleConnection'
import { startFollowing } from './follow'
import { mixingLogger } from './logger'
import { onMixingEvent } from './mixingEvents'
import { getSavedConsole } from './savedConsole'
import { broadcastMixingChanged } from '../../websocket'

/**
 * At start-up: pages hear that the mixer changed and read it again through
 * the permission-checked API; the mix follows the service (default mix and
 * overrides); the operator's moves on the console are watched; and this
 * computer's console connects again, if one was chosen (it may not answer
 * yet).
 */
export async function startMixing(): Promise<void> {
  onMixingEvent(broadcastMixingChanged)
  startFollowing()
  watchOperator()
  const saved = getSavedConsole()
  if (!saved) return
  mixingLogger.info('Connecting the saved mixer', saved)
  await connectConsole(saved)
}
