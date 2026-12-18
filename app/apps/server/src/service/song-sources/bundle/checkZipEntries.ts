import type JSZip from 'jszip'

/** What JSZip keeps of each entry's header: the CRC-32 it was written with. */
interface EntryHeader {
  _data?: { crc32?: number }
}

/**
 * Checks every entry of a ZIP against its CRC-32, one entry at a time, and
 * throws on the first that differs. JSZip's own `checkCRC32` inflates all
 * entries at once: about 600 MB for a source of 26,000 songs, where this
 * holds one song.
 */
export async function checkZipEntries(zip: JSZip): Promise<void> {
  for (const entry of Object.values(zip.files)) {
    if (entry.dir) continue
    const expected = (entry as unknown as EntryHeader)._data?.crc32
    if (typeof expected !== 'number') {
      throw new Error(`Corrupted zip: ${entry.name} has no CRC32`)
    }
    const actual = Bun.hash.crc32(await entry.async('uint8array'))
    if (actual >>> 0 !== expected >>> 0) {
      throw new Error(`Corrupted zip: CRC32 mismatch in ${entry.name}`)
    }
  }
}
