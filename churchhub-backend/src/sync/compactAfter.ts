import type { Bindings } from '../types'

const DEFAULT_COMPACT_AFTER = 40

/** After how many segments a write also writes a snapshot (SYNC_COMPACT_AFTER). */
export const compactAfter = (env: Bindings) =>
  Number(env.SYNC_COMPACT_AFTER) || DEFAULT_COMPACT_AFTER
