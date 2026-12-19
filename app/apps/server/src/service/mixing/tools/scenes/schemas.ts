import { z } from 'zod'

import { reasonArg } from '../console/schemas'

/** A snapshot or backup by its id (osc_backup_list, osc_take_snapshot). */
export const sceneIdArg = z
  .number()
  .int()
  .positive()
  .describe(
    'A snapshot or backup id, from osc_backup_list or osc_take_snapshot',
  )

export const sceneNameArg = z
  .string()
  .max(120)
  .optional()
  .describe(
    'Its name, e.g. "Sunday soundcheck"; omitted: named by when it was taken',
  )

/** What a restore writes: all of a scene, or some strips and sections, and whether the setup too. */
export const restoreInput = z.object({
  id: sceneIdArg,
  strips: z
    .array(z.string())
    .optional()
    .describe(
      'Only these strips, as the scene names them: ["ch/01", "bus/02", "main/st"]',
    ),
  categories: z
    .array(z.string())
    .optional()
    .describe(
      'Only these sections: config, input, gate, dynamics, eq, insert, mix, sends, groups, fx',
    ),
  withSetup: z
    .boolean()
    .default(false)
    .describe(
      'Also write the setup that differs (routing, +48V phantom power, the console settings), which a restore otherwise leaves as it is and lists in `held`. Only when the user asked for it by name.',
    ),
  dryRun: z
    .boolean()
    .default(false)
    .describe('Only say what it would write (`planned`, `held`)'),
  reason: reasonArg,
})

/** A scene file to keep: one osc_backup_files found, or the file's text. */
export const sceneFileInput = z.object({
  fileId: z
    .string()
    .optional()
    .describe('A file id from osc_backup_files: `downloads/Sunday.scn`'),
  text: z
    .string()
    .optional()
    .describe(
      "Or the file's text: a Church Hub scene file or a console's .scn (at most 1 MB)",
    ),
  name: sceneNameArg,
  consoleId: z
    .string()
    .optional()
    .describe(
      'The saved console it belongs to (osc_list_devices); omitted: none',
    ),
})

/** Saves a snapshot or backup as a .scn file in Documents/Church Hub/Mixing. */
export const exportSceneInput = z.object({
  id: sceneIdArg,
  fileName: z
    .string()
    .max(100)
    .optional()
    .describe(
      'The file name without .scn; omitted: its name. Never overwrites a file',
    ),
})
