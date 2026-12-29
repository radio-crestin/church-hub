import type { TrackedResult } from '../../../mixing/changes/types'
import type { MixerTag } from '../../../mixing/mixers/types'
import type { MixParamValue, MixValue } from '../../../mixing/types'

export interface MixerWrite {
  changes: MixValue[]
  /** Why, as the mixer's change log says it. */
  reason: string
  /** A person's own write (a try, and its way back); none for an automation's. */
  userId?: number | null
}

/** A mixer that answers now, as the engine uses it: read values, write them as one change group. */
export interface MixerDriver {
  mixer: MixerTag
  /** Of these values, set together, those this mixer has, can be set to, and an automation may set. */
  taken(values: MixValue[]): Promise<MixValue[]>
  /** What the mixer has now for each value; null when it isn't known. */
  read(values: MixValue[]): Promise<(MixParamValue | null)[]>
  write(write: MixerWrite): Promise<TrackedResult>
}
