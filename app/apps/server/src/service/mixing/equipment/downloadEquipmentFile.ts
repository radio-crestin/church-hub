import { DOWNLOAD_DEADLINE_MS, MAX_FILE_BYTES } from './calibrationLimits'
import type { EquipmentFile } from './types'
import { downloadLink } from '../../song-sources/links/downloadLink'
import { MixingInputError } from '../console/mixingErrors'

const LIMITS = {
  deadlineMs: DOWNLOAD_DEADLINE_MS,
  maxBytes: MAX_FILE_BYTES,
  what: 'a calibration or response file (20 MB at most)',
}

/** Whether bytes are a web page rather than a file. */
function isWebPage(bytes: Uint8Array): boolean {
  const head = new TextDecoder().decode(bytes.subarray(0, 512)).trimStart()
  return /^(?:<!doctype html|<html)/i.test(head)
}

/**
 * Downloads a calibration or response file: https only, never to a private
 * address (as shared song links), 20 MB and 60 s at most.
 */
export async function downloadEquipmentFile(
  url: string,
): Promise<EquipmentFile> {
  let bytes: Uint8Array
  try {
    bytes = await downloadLink(url, LIMITS)
  } catch (error) {
    // The link's fault (not https, private, missing, too big): the request's error.
    throw new MixingInputError(
      `Could not download ${url}: ${error instanceof Error ? error.message : error}`,
    )
  }
  if (isWebPage(bytes)) {
    throw new MixingInputError(
      `${url} is a web page, not a file: open its Downloads section and use the file's own link`,
    )
  }
  const path = new URL(url).pathname
  const fileName = decodeURIComponent(path.slice(path.lastIndexOf('/') + 1))
  return { bytes, fileName: fileName || 'download', source: url }
}
