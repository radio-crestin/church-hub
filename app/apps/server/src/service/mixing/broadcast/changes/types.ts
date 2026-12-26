import type { TrackedApply } from '../../changes/types'
import type { BroadcastTarget, MixParamValue, MixValue } from '../../types'

/** A broadcast mix value as written to the virtual mixer. */
export interface BroadcastValue extends MixValue {
  target: BroadcastTarget
}

/** Who writes to the broadcast mix, as the change log names them. */
export type BroadcastWriter = Pick<
  TrackedApply,
  | 'source'
  | 'reason'
  | 'userId'
  | 'agent'
  | 'sessionId'
  | 'gesture'
  | 'approved'
>

export interface BroadcastApply extends BroadcastWriter {
  changes: BroadcastValue[]
  /** Changes sharing a group are undone together; made when omitted. */
  groupId?: string
  /** A switch of OBS's sound: made whole, whoever makes it, as none is while a service is live. */
  switchesObs?: true
}

/** One broadcast write, with the value it replaced: what an undo writes back. */
export interface BroadcastWrite {
  change: BroadcastValue
  before: MixParamValue | null
  after: MixParamValue | null
}
