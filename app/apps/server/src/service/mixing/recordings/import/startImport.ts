import { importScanned } from './importScanned'
import { planImport } from './planImport'
import { readAndProbe } from './readAndProbe'
import type { ImportContext, ImportOptions } from './types'
import type { Recording } from '../types'

/** Imports a session (one take of an archive edit) as a recording; returns it importing, the tracks follow. */
export async function startImport(
  target: string,
  options: ImportOptions,
  context: ImportContext,
): Promise<Recording> {
  const mediaFolders = options.mediaFolders ?? []
  const read = await readAndProbe(target, mediaFolders)
  return importScanned(
    planImport(read, mediaFolders, context, options),
    options,
    context,
  )
}
