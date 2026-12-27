import { mixValueKey } from '../../mixing/changes/mixValueKey'
import type { MixerRef } from '../../mixing/mixers/types'
import type { MixValue } from '../../mixing/types'
import { mixerAutomationKey } from '../mixer/automationKey'
import { sameValue } from '../mixer/step/sameValue'
import type { AutomationProblem, MixerAutomation, MixerTrigger } from '../types'

/** Null is whichever console is connected, so it may be any of them. */
function shareMixer(a: MixerRef | null, b: MixerRef | null): boolean {
  if (a && b) return a.kind === b.kind && a.id === b.id
  return (a ?? b)?.kind !== 'virtual'
}

/** Whether both apply at the same moment, neither above the other: a song's automation is meant to win over its scene's. */
function sameMoment(a: MixerTrigger, b: MixerTrigger): boolean {
  if (a.kind === 'scene' && b.kind === 'scene') {
    return a.scenes.some((scene) => b.scenes.includes(scene))
  }
  if (a.kind === 'song' && b.kind === 'song') {
    return a.songIds.some((id) => b.songIds.includes(id))
  }
  return a.kind === 'always' && b.kind === 'always'
}

/** The values both set, each to something else. */
function disputed(a: MixerAutomation, b: MixerAutomation): MixValue[] {
  const others = new Map(
    b.values.map((value) => [mixValueKey(value.target, value.param), value]),
  )
  return a.values.filter((value) => {
    const other = others.get(mixValueKey(value.target, value.param))
    return other !== undefined && !sameValue(value.value, other.value)
  })
}

/** The other automations, switched on, that set the same thing to something else at the same moment. */
export function mixerClashes(
  automation: MixerAutomation,
  all: MixerAutomation[],
): AutomationProblem[] {
  if (!automation.enabled) return []
  return all.flatMap((other): AutomationProblem[] => {
    if (other.id === automation.id || !other.enabled) return []
    if (!shareMixer(automation.mixer, other.mixer)) return []
    if (!sameMoment(automation.trigger, other.trigger)) return []
    const values = disputed(automation, other)
    if (values.length === 0) return []
    return [
      {
        kind: 'clash',
        with: [mixerAutomationKey(other.id)],
        values: values.map(({ target, param }) => ({ target, param })),
      },
    ]
  })
}
