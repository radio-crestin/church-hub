import { z } from 'zod'

/** One of the X Air's 64 snapshot slots. */
export const slotArg = z
  .number()
  .int()
  .min(1)
  .max(64)
  .describe('The console snapshot slot, 1-64 (console_snapshots_list)')

/** One of them, or a scene of a WING's open show by its place. */
export const loadSlotArg = z
  .number()
  .int()
  .min(1)
  .max(16384)
  .describe(
    "The slot, 1-64, or a WING's scene by its place in the show (console_snapshots_list)",
  )
