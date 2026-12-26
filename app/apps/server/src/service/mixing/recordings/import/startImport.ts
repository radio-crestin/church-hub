import { importScanned } from './importScanned'
import { planImport } from './planImport'
import { readAndProbe } from './readAndProbe'
import type { ImportContext, ImportOptions } from './types'
import { saveInBackground } from '../../../../db/writeTurns'
import type { Recording } from '../types'

/** Imports a session (one take of an archive edit) as a recording; returns it importing, the tracks follow. */
export async function startImport(
  target: string,
  options: ImportOptions,
  context: ImportContext,
): Promise<Recording> {
  const mediaFolders = options.mediaFolders ?? []
  const read = await readAndProbe(target, mediaFolders)
  const scanned = planImport(read, mediaFolders, context, options)
  return saveInBackground(() => importScanned(scanned, options, context))
}
