import { runningTry, setRunningTry } from './runningTry'
import { automationsChanged } from '../../automationsChanged'
import { automationsLogger } from '../../logger'
import { mixerFor } from '../drivers/mixerFor'
import { sameValue } from '../step/sameValue'

/**
 * Puts the mixer back as it was before the try, but for what someone moved
 * meanwhile. Inside a turn (inTurn). A mixer that went away meanwhile keeps
 * what it had: that is said in the log.
 */
export async function endTry(): Promise<void> {
  const tried = runningTry()
  if (!tried) return
  setRunningTry(null)
  try {
    const driver = mixerFor(tried.mixer)
    const now = await driver.read(tried.set)
    const untouched = tried.before.filter((_, i) =>
      sameValue(now[i] ?? null, tried.set[i]?.value ?? null),
    )
    if (untouched.length > 0) {
      await driver.write({
        changes: untouched,
        reason: 'The automation’s try ended',
        userId: tried.userId,
      })
    }
  } catch (error) {
    automationsLogger.error(`Ending an automation's try failed: ${error}`)
  }
  automationsChanged()
}
