import { connectConsole } from './console/consoleConnection'
import { mixingLogger } from './logger'
import { getSavedConsole } from './savedConsole'

/** At start-up: connects this computer's console again, if one was chosen. */
export async function startMixing(): Promise<void> {
  const saved = getSavedConsole()
  if (!saved) return
  mixingLogger.info('Connecting the saved mixer', saved)
  await connectConsole(saved)
}
