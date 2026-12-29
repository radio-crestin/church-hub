import type { MixerTag } from '../../types'

/** One of the console's own snapshot slots (an X Air keeps 64), or a scene of a WING's show. */
export interface ConsoleSnapshotSlot {
  slot: number
  /** Empty: nothing is saved there. */
  name: string
  /** One + (recalled) or - (kept safe) per section; empty when the console doesn't say. */
  scope: string
}

export interface ConsoleSnapshots {
  slots: ConsoleSnapshotSlot[]
  /** The show the scenes are of (a WING; empty: none is open); null for numbered slots. */
  show: string | null
  lastLoaded: { slot: number; name: string } | null
  /** The console it acted on (CH-324); null with none chosen. */
  mixer: MixerTag | null
}

export interface ConsoleSnapshotLoad {
  slot: number
  name: string
  groupId: string | null
  changed: number
  backupId: number
  /** The console it acted on (CH-324); null with none chosen. */
  mixer: MixerTag | null
}
