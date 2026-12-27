import { newDraft } from './newDraft'
import type { Draft } from './types'
import type { AutomationWhat } from '../types'

/** A saved mixer automation, to be changed. */
export function draftOf({
  automation: { trigger, mixer, values, atEnd },
  songs,
}: Extract<AutomationWhat, { kind: 'mixer' }>): Draft {
  return {
    ...newDraft(),
    when: trigger.kind,
    act: 'mixer',
    scenes: trigger.kind === 'scene' ? trigger.scenes : [],
    songs,
    mixer,
    values,
    atEnd,
  }
}
