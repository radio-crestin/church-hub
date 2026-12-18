import { z } from 'zod'

/** The cameras a sync tool works on. */
export const camerasArg = z
  .array(z.string().min(1))
  .optional()
  .describe(
    'OBS input names to measure (default: the cameras visible in the scene given, else in some scene; hidden ones, media files and hidden NDI feeds are left out)',
  )

/** The scene whose cameras a sync tool works on. */
export const sceneArg = z
  .string()
  .min(1)
  .optional()
  .describe(
    "An OBS scene: measure or save that scene's cameras (its profile is for that scene)",
  )

/** The OBS input that carries the mixer. */
export const audioArg = z
  .string()
  .min(1)
  .optional()
  .describe(
    'The OBS audio input that carries the mixer (default: the one named or wired like the mixer, e.g. X-AIR, that the stream uses: ' +
      'on program, else visible in a scene; when several are, or only a hidden one, the tool refuses with the list: ask the user)',
  )
