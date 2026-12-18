import { z } from 'zod'

/** Choosing a room for the console. */
export const activeInput = z
  .literal(true)
  .optional()
  .describe(
    "true: the active console mixes in this room from now on (each saved console keeps its own; with no console, the room until one is chosen)",
  )
