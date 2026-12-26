import { z } from 'zod'

export const mediaFoldersArg = z
  .array(z.string())
  .optional()
  .describe(
    "Folders to look in for audio files the session can't find (moved project, another disk); also where a Waveform project file is",
  )

export const takeArg = z
  .string()
  .optional()
  .describe(
    "An archive edit's take to read (its id from takes; default the newest)",
  )

export const routingFromArg = z
  .string()
  .optional()
  .describe(
    "Map tracks recorded from the console's USB with the USB routing saved with this recording (routingThen.recordingId) instead of the console's now",
  )

export const aiMixingFolderArg = z
  .string()
  .optional()
  .describe(
    "A folder with AI Mixing's recordings copied from another computer: its recordings folder, the one around it, or one recording's (default: AI Mixing's own on this computer)",
  )
