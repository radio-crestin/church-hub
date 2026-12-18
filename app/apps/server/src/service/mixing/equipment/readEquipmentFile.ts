import { Buffer } from 'node:buffer'

import {
  EQUIPMENT_FILE_EXTENSIONS,
  MAX_FILE_BYTES,
  MAX_TEXT_BYTES,
  TEXT_FILE_EXTENSIONS,
} from './calibrationLimits'
import { downloadEquipmentFile } from './downloadEquipmentFile'
import { isUrl } from './isUrl'
import { readLocalEquipmentFile } from './readLocalEquipmentFile'
import { requireFileExtension } from './requireFileExtension'
import type { EquipmentFile, EquipmentFileSource } from './types'
import { MixingInputError } from '../console/mixingErrors'

/** A calibration or response file from pasted text, a URL, a path on this computer or an upload. */
export async function readEquipmentFile(
  from: EquipmentFileSource,
): Promise<EquipmentFile> {
  if ('text' in from) {
    const fileName = from.fileName?.trim() || 'pasted.txt'
    requireFileExtension(fileName, TEXT_FILE_EXTENSIONS)
    if (Buffer.byteLength(from.text) > MAX_TEXT_BYTES) {
      throw new MixingInputError('Pasted text is larger than 2 MB')
    }
    return {
      bytes: new TextEncoder().encode(from.text),
      fileName,
      source: from.fileName ? `pasted ${fileName}` : 'pasted text',
    }
  }
  if ('bytes' in from) {
    requireFileExtension(from.fileName, EQUIPMENT_FILE_EXTENSIONS)
    if (from.bytes.byteLength > MAX_FILE_BYTES) {
      throw new MixingInputError(`${from.fileName} is larger than 20 MB`)
    }
    return { ...from, source: `uploaded ${from.fileName}` }
  }
  const source = from.source.trim()
  return isUrl(source)
    ? downloadEquipmentFile(source)
    : readLocalEquipmentFile(source)
}
