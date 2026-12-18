import { extensionOf } from './extensionOf'
import { isOdsBytes } from './isOdsBytes'
import type { EquipmentFile } from './types'

/** A .zip, by its name or by its bytes (a download link without one); spreadsheets are zips too, so not those. */
export function isZipFile(file: EquipmentFile): boolean {
  const ext = extensionOf(file.fileName)
  if (ext === '.zip') return true
  const [p, k, three, four] = file.bytes
  const zipBytes = p === 0x50 && k === 0x4b && three === 3 && four === 4
  return (
    zipBytes && ext !== '.ods' && ext !== '.xlsx' && !isOdsBytes(file.bytes)
  )
}
