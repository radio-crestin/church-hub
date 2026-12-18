import { MixingInputError } from '../../console/mixingErrors'
import type { EquipmentFileSource } from '../../equipment'

/** The file an import tool was given: pasted text, or a path or URL. */
export function fileSourceOf(input: {
  source?: string
  text?: string
  fileName?: string
}): EquipmentFileSource {
  if (input.text !== undefined && input.source !== undefined) {
    throw new MixingInputError('Give source or text, not both')
  }
  if (input.text !== undefined) {
    return { text: input.text, fileName: input.fileName }
  }
  if (input.source !== undefined) return { source: input.source }
  throw new MixingInputError(
    'Give source (an https URL or a file path), text with fileName, or remove: true',
  )
}
