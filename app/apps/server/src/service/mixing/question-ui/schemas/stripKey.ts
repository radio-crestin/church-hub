import { z } from 'zod'

/** A strip, a send, an effect or a preamp by its key: what the shown control reads its values from. */
export const stripKeySchema = z
  .string()
  .min(1)
  .max(40)
  .regex(/^[a-z]+(:\d+){0,2}$/, 'A key like channel:3, bus:1 or main')
  .describe(
    'Draw it from the console as it is now: a key like "channel:3", "bus:1", "fx:2" or "main". With `of`, the values you give are the ones you would set, drawn over what it has now (before); leave them out to show it as it is.',
  )
