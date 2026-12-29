import { z } from 'zod'

/** Which virtual mixer a broadcast_* tool is about. */
export const mixerArg = z
  .string()
  .min(1)
  .optional()
  .describe(
    'Which virtual mixer, by id (list_mixers); default: the one that plays now',
  )
