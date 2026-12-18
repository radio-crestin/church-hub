import { MixingInputError } from '../../console/mixingErrors'
import type { EquipmentFileSource } from '../../equipment'
import { isUrl } from '../../equipment/isUrl'
import { requireAdminOrLocalAgent } from '../../mcp/requireAdminOrLocalAgent'
import type { ToolCaller } from '../../mcp/types'

/**
 * The file an import tool was given: pasted text, or a path or URL. A path
 * reads this computer's files, so only an administrator or an agent on this
 * computer may give one; a person on a phone uploads the file instead.
 */
export function fileSourceOf(
  input: {
    source?: string
    text?: string
    fileName?: string
  },
  caller: ToolCaller,
): EquipmentFileSource {
  if (input.text !== undefined && input.source !== undefined) {
    throw new MixingInputError('Give source or text, not both')
  }
  if (input.text !== undefined) {
    return { text: input.text, fileName: input.fileName }
  }
  if (input.source !== undefined) {
    if (!isUrl(input.source))
      requireAdminOrLocalAgent(
        caller,
        'import a file from this computer (upload it instead)',
      )
    return { source: input.source }
  }
  throw new MixingInputError(
    'Give source (an https URL or a file path), text with fileName, or remove: true',
  )
}
