import { readyMixers } from './drivers/readyMixers'
import { inTurn } from './inTurn'
import { forgetStamps } from './step/mixerMemory'
import { stepMixer } from './stepMixer'
import { readMixerAutomations } from './store/readMixerAutomations'
import { endTry } from './try/endTry'
import { isPaused } from '../gate/pausedTypes'
import { automationsLogger } from '../logger'
import type { RunCause } from '../types'

let running: Promise<void> | null = null
let next: RunCause | null = null

async function followOnce(cause: RunCause): Promise<void> {
  if (isPaused('mixer')) {
    forgetStamps()
    return
  }
  // A try gives the mixer back first: what it changed is never taken for how the mixer was.
  await endTry()
  const automations = readMixerAutomations()
  for (const driver of readyMixers()) {
    await stepMixer(driver, automations, cause).catch((error) =>
      automationsLogger.error(
        `The automations failed on ${driver.mixer.name ?? driver.mixer.id} (${cause.kind}): ${error}`,
      ),
    )
  }
}

async function drain(): Promise<void> {
  try {
    while (next !== null) {
      const cause = next
      next = null
      await inTurn(() => followOnce(cause))
    }
  } finally {
    running = null
  }
}

/**
 * Brings every mixer that answers to what its automations want where the
 * service is now. Nothing while they are paused. Calls made while one runs
 * fold into one more run, with the latest cause.
 */
export function followMixers(cause: RunCause): Promise<void> {
  next = cause
  running ??= drain()
  return running
}
