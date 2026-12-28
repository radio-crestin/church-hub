import { z } from 'zod'

/** The mixer a configuration tool acts on (list_mixers). */
export const mixerRefArg = z
  .object({
    kind: z.enum(['console', 'virtual']),
    id: z.string().describe("The console's or virtual mixer's id"),
  })
  .optional()
  .describe(
    'The mixer (list_mixers): the connected console when omitted. A console must be the connected one.',
  )

/** One of its saved configurations (list_mixers); never the default one, 0. */
export const configurationIdArg = z
  .number()
  .int()
  .positive()
  .describe("The configuration's id (list_mixers)")
