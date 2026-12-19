import type { ChainEffect } from '../types'

/** One slot's chain as a song keeps it. */
export interface SongHostFxSlot {
  slotId: string
  name: string
  chain: ChainEffect[]
}

/** The Host FX saved with a library song (`mixing_song_hostfx`). */
export interface SongHostFx {
  /** The library song's id, as text. */
  songId: string
  slots: SongHostFxSlot[]
  savedAt: number
}
