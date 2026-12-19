import type { MixerTag } from '../../types'

/** One of the console's own snapshot slots (an X Air keeps 64). */
export interface ConsoleSnapshotSlot {
  slot: number
  /** Empty: nothing is saved there. */
  name: string
  /** One + (recalled) or - (kept safe) per section; empty when the console doesn't say. */
  scope: string
}

export interface ConsoleSnapshots {
  slots: ConsoleSnapshotSlot[]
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
