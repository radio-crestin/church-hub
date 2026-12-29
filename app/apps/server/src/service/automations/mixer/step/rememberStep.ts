import type { MixerMemory, WantedValue } from './types'
import { wantedStamp } from './wantedValues'
import type { MixParamValue, MixValue } from '../../../mixing/types'
import type { MixerAutomation } from '../../types'

export interface StepOutcome {
  wanted: Map<string, WantedValue>
  active: MixerAutomation[]
  /** What the mixer had before the step. */
  was: Map<string, MixParamValue | null>
  /** What the step wrote, as the mixer has it. */
  wrote: Map<string, MixParamValue>
  /** What the mixer didn't take: the next moment tries it again. */
  missed: Set<string>
  /** By the model the step loaded: the settings that went with the one before it. */
  resets: Map<string, MixValue[]>
}

/** The values the normal mix sets itself: they go back to it, not to what they were before. */
function normalMixKeys(
  active: MixerAutomation[],
  keyOf: (value: MixValue) => string,
): Set<string> {
  return new Set(
    active
      .filter(({ trigger }) => trigger.kind === 'always')
      .flatMap(({ values }) => values.map(keyOf)),
  )
}

/** After a step: what each value was brought to, and what it goes back to when its scene or song ends. */
export function rememberStep(
  memory: MixerMemory,
  { wanted, active, was, wrote, missed, resets }: StepOutcome,
  keyOf: (value: MixValue) => string,
): void {
  const normal = normalMixKeys(active, keyOf)
  for (const key of [...memory.set.keys(), ...memory.before.keys()]) {
    if (wanted.has(key) || missed.has(key)) continue
    memory.set.delete(key)
    memory.before.delete(key)
    memory.resets.delete(key)
  }
  for (const [key, entry] of wanted) {
    const current = was.get(key) ?? null
    // What an automation leaves as it is has nothing to go back to.
    const goesBack = !normal.has(key) && entry.automation.atEnd === 'restore'
    if (!goesBack) memory.before.delete(key)
    else if (!memory.before.has(key) && current !== null) {
      memory.before.set(key, { ...entry.value, value: current } as MixValue)
    }
    const { trigger, atEnd } = entry.automation
    const own = resets.get(key)
    if (trigger.kind === 'always' || atEnd === 'leave') {
      memory.resets.delete(key)
    } else if (own && !memory.resets.has(key)) memory.resets.set(key, own)
    const stamp = wantedStamp(entry)
    if (missed.has(key) || memory.set.get(key)?.stamp === stamp) continue
    memory.set.set(key, {
      stamp,
      value: wrote.get(key) ?? current ?? entry.value.value,
      always: entry.automation.trigger.kind === 'always',
      atEnd: entry.automation.atEnd,
    })
  }
  memory.active = active
}
