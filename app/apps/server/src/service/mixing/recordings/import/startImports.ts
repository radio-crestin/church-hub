import { importScanned } from './importScanned'
import { planImport } from './planImport'
import { readAndProbe } from './readAndProbe'
import type { ImportContext, ImportOptions } from './types'
import { saveInBackground } from '../../../../db/writeTurns'
import { MixingInputError } from '../../console/mixingErrors'
import type { Recording } from '../types'

/**
 * Several takes of an archive edit (`"all"`: every take in it), each its own recording, named after the session and
 * the take's date. The session is read once, and every take is checked before any is imported.
 */
export async function startImports(
  target: string,
  options: Omit<ImportOptions, 'take'> & { takes: string[] | 'all' },
  context: ImportContext,
): Promise<Recording[]> {
  const mediaFolders = options.mediaFolders ?? []
  const read = await readAndProbe(target, mediaFolders)
  const inEdit = read.takes.filter((t) => t.inEdit)
  if (inEdit.length === 0) {
    throw new MixingInputError(
      'This session holds one take: import it without choosing takes.',
    )
  }
  const ids = options.takes === 'all' ? inEdit.map((t) => t.id) : options.takes
  if (ids.length === 0) throw new MixingInputError('Choose at least one take.')
  const scans = ids.map((take) =>
    planImport(read, mediaFolders, context, {
      take,
      routingFrom: options.routingFrom,
    }),
  )
  return saveInBackground(() =>
    scans.map((scanned) => importScanned(scanned, options, context, true)),
  )
}
