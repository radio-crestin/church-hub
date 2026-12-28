/** A virtual mixer of this computer. Its mix (channels, buses, output) is saved apart: readBroadcast(id). */
export interface VirtualMixerSaved {
  id: string
  /** What people call it; null: the ready-made one, never renamed. */
  name: string | null
  /** The saved console whose USB inputs and mutes it reads; null: whichever console is chosen. */
  sourceConsoleId: string | null
  /** A room of its own; absent: its console's room. */
  roomId?: string
}

export interface VirtualMixers {
  mixers: VirtualMixerSaved[]
  /** The one the engine plays: many are saved, one plays at a time. Null once all were removed. */
  playing: string | null
}
