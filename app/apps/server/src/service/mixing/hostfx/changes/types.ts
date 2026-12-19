import type { TrackedApply } from '../../changes/types'
import type { HostFxTarget, MixParamValue, MixValue } from '../../types'

/** Who writes to Host FX, as the change log names them. */
export type HostFxWriter = Pick<
  TrackedApply,
  'source' | 'reason' | 'userId' | 'agent' | 'sessionId'
>

/** How a chain write is logged: by whom, and in which change group (one tool call, one recall, one switch). */
export interface ChainLog {
  writer: HostFxWriter
  groupId: string
}

/** A Host FX value as written to the virtual mixer. */
export interface HostFxValue extends MixValue {
  target: HostFxTarget
}

/** One Host FX write, with the value it replaced: what an undo writes back. */
export interface HostFxWrite {
  change: HostFxValue
  before: MixParamValue | null
  after: MixParamValue | null
}
