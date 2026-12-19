import { planImport } from './planImport'
import { readAndProbe } from './readAndProbe'
import type { ImportChoice, ImportContext, ImportPlan } from './types'

/** Reads a session without importing it: its tracks, files, rates and a proposed channel per track. */
export async function scanSession(
  target: string,
  mediaFolders: string[],
  context: ImportContext,
  choice: ImportChoice = {},
): Promise<ImportPlan> {
  return planImport(
    await readAndProbe(target, mediaFolders),
    mediaFolders,
    context,
    choice,
  ).plan
}
