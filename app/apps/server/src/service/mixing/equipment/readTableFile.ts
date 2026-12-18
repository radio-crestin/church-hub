import { decodeText } from './decodeText'
import { extensionOf } from './extensionOf'
import { isOdsBytes } from './isOdsBytes'
import { odsText } from './odsText'
import { rtfToText } from './rtfToText'
import { tableFromText } from './tableFromText'
import type { FoundTable } from './types'
import { xlsxText } from './xlsxText'
import { MixingInputError } from '../console/mixingErrors'

const UNSUPPORTED = ['.xls', '.numbers', '.pdf', '.doc', '.docx']

/** The table in one file (not a .zip), read by its extension and content. */
export async function readTableFile(
  name: string,
  data: Uint8Array,
): Promise<FoundTable> {
  const ext = extensionOf(name)
  if (ext === '.ods' || isOdsBytes(data)) {
    return tableFromText(await odsText(data, name), name)
  }
  if (ext === '.xlsx') return tableFromText(await xlsxText(data, name), name)
  const text = decodeText(data)
  if (ext === '.rtf' || text.trimStart().startsWith('{\\rtf')) {
    return tableFromText(rtfToText(text), name)
  }
  if (UNSUPPORTED.includes(ext)) {
    throw new MixingInputError(
      `${name}: ${ext} is not supported; export it as .csv, .txt or .ods`,
    )
  }
  return tableFromText(text, name)
}
