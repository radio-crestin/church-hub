import { z } from 'zod'

/** AI Mixing's setup is some tens of kilobytes: a bigger file is another one. */
const MAX_TEXT = 5_000_000

export const aiMixingFilesArg = z
  .array(
    z.object({
      name: z.string().min(1).max(255),
      text: z.string().max(MAX_TEXT).describe('Its whole text, as it is'),
    }),
  )
  .min(1)
  .max(2)
  .optional()
  .describe(
    "AI Mixing's files from another computer: broadcast.json, and audio-engine.json for its sound card settings. " +
      'Omitted: the ones found on this computer',
  )
