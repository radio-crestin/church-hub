import JSZip from 'jszip'

import { MixingInputError } from '../console/mixingErrors'

/** A .zip (or .ods, .xlsx) archive, or a MixingInputError naming the file. */
export async function loadZip(data: Uint8Array, name: string): Promise<JSZip> {
  try {
    return await JSZip.loadAsync(data)
  } catch (error) {
    throw new MixingInputError(`${name} is not a readable archive: ${error}`)
  }
}
