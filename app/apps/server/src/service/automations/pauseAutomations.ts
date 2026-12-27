import type { Access } from './access'
import { automationsChanged } from './automationsChanged'
import { readPausedTypes, savePausedTypes } from './gate/pausedTypes'
import { mayChange } from './list/mayUse'
import { followMixers } from './mixer/followMixers'
import { PROVIDERS } from './providers'
import { AUTOMATION_TYPES, type AutomationType } from './types'
import { haltAutoplay } from '../schedule-automation'

/** The groups that can be paused: those with something a pause stops. */
const withSomethingToPause = () =>
  AUTOMATION_TYPES.filter((type) =>
    PROVIDERS.some((one) => one.type === type && !one.keepsRunning),
  )

/** The groups someone may pause: they may change every kind of automation in them. */
export const pausableTypes = (access: Access): AutomationType[] =>
  withSomethingToPause().filter((type) =>
    PROVIDERS.filter((one) => one.type === type).every((one) =>
      mayChange(one, access),
    ),
  )

/** Pauses these groups, or lets them go on; false (and nothing changed) when the person may not for one of them. */
export function pauseAutomations(
  types: AutomationType[],
  paused: boolean,
  access: Access,
): boolean {
  const allowed = pausableTypes(access)
  if (!types.every((type) => allowed.includes(type))) return false
  const now = new Set(readPausedTypes())
  for (const type of types) {
    if (paused) now.add(type)
    else now.delete(type)
  }
  savePausedTypes(AUTOMATION_TYPES.filter((type) => now.has(type)))
  automationsChanged()
  if (paused && types.includes('presentations')) haltAutoplay()
  // Going on, the mixers catch up at once with the scene and song of now.
  if (types.includes('mixer')) void followMixers({ kind: 'edited' })
  return true
}
