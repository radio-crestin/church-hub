import type { MixParamValue, MixValue } from '../../../mixing/types'
import type { AtEnd, MixerAutomation } from '../../types'

/** A value the automations that apply now want, and the one that sets it. */
export interface WantedValue {
  value: MixValue
  automation: MixerAutomation
}

/** A value an automation brought the mixer to. */
export interface SetValue {
  /** The automation and value that set it (wantedStamp): the same again is never written again. */
  stamp: string
  /** What the mixer had right after. */
  value: MixParamValue
  /** Set by the normal mix, which other automations go back to. */
  always: boolean
  atEnd: AtEnd
}

/**
 * What the automations did to one mixer so far. `set`: what each value was
 * brought to; it is written when its moment comes, not again at every other
 * one. `before`: what the mixer had before a scene or song set a value the
 * normal mix doesn't. Keyed by mixValueKey.
 */
export interface MixerMemory {
  active: MixerAutomation[]
  set: Map<string, SetValue>
  before: Map<string, MixValue>
  /** By the model an automation loaded (a WING's compressor): the settings the one before it had, which go back with it. */
  resets: Map<string, MixValue[]>
}

/** What one step does to a mixer. */
export interface MixerStep {
  writes: MixValue[]
  /** Someone moved them since the automation set them: not put back. */
  leftAlone: MixValue[]
}
