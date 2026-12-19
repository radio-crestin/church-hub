import { z } from 'zod'

/** One of the X Air's 64 snapshot slots. */
export const slotArg = z
  .number()
  .int()
  .min(1)
  .max(64)
  .describe('The console snapshot slot, 1-64 (console_snapshots_list)')
