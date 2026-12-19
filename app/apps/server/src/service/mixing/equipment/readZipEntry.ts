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

/** Inflates an entry, stopping as soon as it passes `max` bytes: the directory's size can lie. */
function inflateAtMost(
  entry: JSZip.JSZipObject,
  max: number,
  tooLarge: () => Error,
): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const chunks: Uint8Array[] = []
    let size = 0
    const stream = entry.nodeStream('nodebuffer')
    stream.on('data', (chunk: Uint8Array) => {
      size += chunk.byteLength
      if (size <= max) return void chunks.push(chunk)
      stream.pause()
      stream.removeAllListeners('data')
      reject(tooLarge())
    })
    stream.on('error', reject)
    stream.on('end', () => resolve(new Uint8Array(Buffer.concat(chunks))))
  })
}

/** A file's bytes from an archive; one too big to be a table (a zip bomb) is refused, whatever size it declares. */
export async function readZipEntry(
  zip: JSZip,
  path: string,
  archiveName: string,
): Promise<Uint8Array> {
  const entry = zip.file(path)
  if (!entry) {
    throw new MixingInputError(`${archiveName} has no ${path}`)
  }
  const tooLarge = () =>
    new MixingInputError(`${archiveName}: ${path} is too large`)
  if (declaredSize(entry) > MAX_FILE_BYTES) throw tooLarge()
  return inflateAtMost(entry, MAX_FILE_BYTES, tooLarge)
}
