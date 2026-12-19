import { z } from 'zod'

/** The mixer a configuration tool acts on (list_mixers). */
export const mixerRefArg = z
  .object({
    kind: z.enum(['console', 'virtual']),
    id: z.string().describe("The console's id, or `virtual`"),
  })
  .optional()
  .describe(
    'The mixer (list_mixers): the connected console when omitted. A console must be the connected one.',
  )
