import type JSZip from 'jszip'

import { MAX_FILE_BYTES } from './calibrationLimits'
import { MixingInputError } from '../console/mixingErrors'

/** The size an archive's directory gives a file: JSZip keeps it, its types do not show it. */
function declaredSize(entry: JSZip.JSZipObject): number {
  return (
    (entry as unknown as { _data?: { uncompressedSize?: number } })._data
      ?.uncompressedSize ?? 0
  )
}

/** A file's bytes from an archive; one too big to be a table (a zip bomb) is refused. */
export async function readZipEntry(
  zip: JSZip,
  path: string,
  archiveName: string,
): Promise<Uint8Array> {
  const entry = zip.file(path)
  if (!entry) {
    throw new MixingInputError(`${archiveName} has no ${path}`)
  }
  if (declaredSize(entry) > MAX_FILE_BYTES) {
    throw new MixingInputError(`${archiveName}: ${path} is too large`)
  }
  return entry.async('uint8array')
}
