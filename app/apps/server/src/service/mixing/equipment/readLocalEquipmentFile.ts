import { basename, isAbsolute } from 'node:path'

import { EQUIPMENT_FILE_EXTENSIONS, MAX_FILE_BYTES } from './calibrationLimits'
import { requireFileExtension } from './requireFileExtension'
import type { EquipmentFile } from './types'
import { MixingInputError } from '../console/mixingErrors'

/** A file on this computer the person picked: an absolute path, an allowed extension, 20 MB at most. */
export async function readLocalEquipmentFile(
  path: string,
): Promise<EquipmentFile> {
  if (!isAbsolute(path)) {
    throw new MixingInputError(`Give the file's full path, not ${path}`)
  }
  const fileName = basename(path)
  requireFileExtension(fileName, EQUIPMENT_FILE_EXTENSIONS)
  const file = Bun.file(path)
  if (!(await file.exists())) {
    throw new MixingInputError(`File not found: ${path}`)
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new MixingInputError(`${fileName} is larger than 20 MB`)
  }
  return {
    bytes: new Uint8Array(await file.arrayBuffer()),
    fileName,
    source: path,
  }
}
