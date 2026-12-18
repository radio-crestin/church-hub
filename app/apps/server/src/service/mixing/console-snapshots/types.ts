/** Which mixer a console snapshot write acted on: the console itself. */
export interface ConsoleMixerRef {
  kind: 'console'
  /** The saved console's id (Settings › Consoles), or its address when it isn't saved. */
  id: string
  name: string
}

/** One of the console's own snapshot slots (an X Air keeps 64). */
export interface ConsoleSnapshotSlot {
  /** 1-64. */
  slot: number
  /** Empty: nothing is saved there. */
  name: string
  /** What loading it recalls: one + (recalled) or - (kept safe) per section; empty when the console doesn't say. */
  scope: string
}

export interface ConsoleSnapshots {
  slots: ConsoleSnapshotSlot[]
  /** The slot loaded last, as the console reports it; null when none was. */
  lastLoaded: { slot: number; name: string } | null
  mixer: ConsoleMixerRef
}

/** What a load changed: logged as one change group, which one Undo puts back. */
export interface ConsoleSnapshotLoad {
  slot: number
  name: string
  /** The change group (null when the slot held the mix as it was). */
  groupId: string | null
  /** How many parameters it changed. */
  changed: number
  /** The backup kept just before the load (Scenes › Backups). */
  backupId: number
  mixer: ConsoleMixerRef
}

export interface ConsoleSnapshotWrite {
  slot: number
  name: string
  mixer: ConsoleMixerRef
}
