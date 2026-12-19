import { MIN_POINTS } from './calibrationLimits'
import { isZipFile } from './isZipFile'
import { loadZip } from './loadZip'
import { readTableFile } from './readTableFile'
import { readZipEntry } from './readZipEntry'
import type { EquipmentFile, FoundTable } from './types'
import { MixingInputError } from '../console/mixingErrors'
import { mixingLogger } from '../logger'

/** Whether an archive entry is a file worth reading (not a folder, hidden or system file). */
function isTableCandidate(path: string): boolean {
  const member = path.slice(path.lastIndexOf('/') + 1)
  return (
    !path.endsWith('/') &&
    !member.startsWith('.') &&
    !path.includes('__MACOSX') &&
    member.toLowerCase() !== 'desktop.ini'
  )
}

/** The table of a file, or the tables of every calibration-looking file inside a .zip. */
export async function findTables(file: EquipmentFile): Promise<FoundTable[]> {
  if (!isZipFile(file)) {
    return [await readTableFile(file.fileName, file.bytes)]
  }
  const zip = await loadZip(file.bytes, file.fileName)
  const found: FoundTable[] = []
  for (const path of Object.keys(zip.files).filter(isTableCandidate)) {
    const member = path.slice(path.lastIndexOf('/') + 1)
    try {
      const table = await readTableFile(
        member,
        await readZipEntry(zip, path, file.fileName),
      )
      if (table.rows.length >= MIN_POINTS) found.push({ ...table, name: path })
    } catch (error) {
      // A file in the archive that is not a table (a readme, a picture) is passed over.
      if (!(error instanceof MixingInputError)) throw error
      mixingLogger.debug('Skipped a file in an equipment archive', {
        archive: file.fileName,
        path,
        error: error.message,
      })
    }
  }
  return found
}
