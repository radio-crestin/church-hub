/** One of the console's own snapshot slots (an X Air keeps 64). */
export interface ConsoleSnapshotSlot {
  slot: number
  /** Empty: nothing is saved there. */
  name: string
  /** One + (recalled) or - (kept safe) per section; empty when the console doesn't say. */
  scope: string
}

export interface ConsoleMixerRef {
  kind: 'console'
  id: string
  name: string
}

export interface ConsoleSnapshots {
  slots: ConsoleSnapshotSlot[]
  lastLoaded: { slot: number; name: string } | null
  mixer: ConsoleMixerRef
}

export interface ConsoleSnapshotLoad {
  slot: number
  name: string
  groupId: string | null
  changed: number
  backupId: number
  mixer: ConsoleMixerRef
}
