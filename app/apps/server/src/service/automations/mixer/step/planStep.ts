import { sameValue } from './sameValue'
import type { MixerMemory, MixerStep, SetValue, WantedValue } from './types'
import { wantedStamp } from './wantedValues'
import type { MixParamValue, MixValue } from '../../../mixing/types'

/** The scene or song that set a value ended: whether it goes back, stays, or stays because a hand moved it since. */
function ending(
  last: SetValue,
  now: MixParamValue | null,
): 'back' | 'stays' | 'moved' {
  if (last.atEnd === 'leave') return 'stays'
  return sameValue(now, last.value) ? 'back' : 'moved'
}

/**
 * What brings a mixer to what the automations want now: only the values this
 * moment changes, and that the mixer doesn't have yet. A value only a scene
 * or a song set goes back to what it was before; one a hand moved since stays
 * where the hand left it, until another scene or song sets it.
 */
export function planStep(
  wanted: Map<string, WantedValue>,
  memory: MixerMemory,
  now: Map<string, MixParamValue | null>,
): MixerStep {
  const step: MixerStep = { writes: [], leftAlone: [] }
  const goBack = (last: SetValue, key: string, value: MixValue) => {
    const current = now.get(key) ?? null
    const how = ending(last, current)
    if (how === 'moved') step.leftAlone.push(value)
    if (how === 'back' && !sameValue(current, value.value)) {
      step.writes.push(value, ...(memory.resets.get(key) ?? []))
    }
  }

  for (const [key, entry] of wanted) {
    const last = memory.set.get(key)
    if (last?.stamp === wantedStamp(entry)) continue
    if (last && !last.always && entry.automation.trigger.kind === 'always') {
      goBack(last, key, entry.value)
    } else if (!sameValue(now.get(key) ?? null, entry.value.value)) {
      step.writes.push(entry.value)
    }
  }
  for (const [key, last] of memory.set) {
    const before = memory.before.get(key)
    if (!wanted.has(key) && before) goBack(last, key, before)
  }
  return step
}
