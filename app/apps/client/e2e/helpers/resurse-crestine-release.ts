import JSZip from 'jszip'

import type { FakeS3 } from './fake-s3'
import { openSongXml } from './song-folder-source'

const FILE = '/song-sources/resurse-crestine.chsongs'
const ts = Date.now()

/** A Resurse Creștine song file with a song for each line and this checksum. */
export async function resurseCrestineFile(
  checksum: string,
  lines: string[],
): Promise<Buffer> {
  const zip = new JSZip()
  const songs = lines.map((line, index) => {
    const title = `RC Release ${ts} ${index}`
    const path = `${title}.opensong`
    zip.file(path, openSongXml(title, [line]))
    return {
      id: `rc-${ts}-${index}`,
      title,
      path,
      hash: `${checksum}-${index}`,
    }
  })
  zip.file(
    'manifest.json',
    JSON.stringify({
      format: 'church-hub-song-bundle',
      version: 2,
      name: 'Resurse Creștine',
      categoryName: 'Resurse Crestine',
      checksum,
      updatedAt: new Date().toISOString(),
      songs,
    }),
  )
  return zip.generateAsync({ type: 'nodebuffer' })
}

/**
 * Publishes the file and its `.sha256` on the stand-in release, as the
 * archive workflow does.
 */
export function publishResurseCrestine(
  s3: FakeS3,
  archive: Buffer,
  published: string,
) {
  s3.objects.set(FILE, archive)
  s3.objects.set(`${FILE}.sha256`, Buffer.from(`${published}\n`))
}
