import { listRecordings } from './listRecordings'
import type { Recording } from './types'
import { MixingInputError } from '../console/mixingErrors'

/** The recording with `id`, or an input error naming it. */
export function getRecording(id: string): Recording {
  const [recording] = listRecordings(id)
  if (!recording) {
    throw new MixingInputError(
      `Recording "${id}" not found. See recording_list.`,
    )
  }
  return recording
}
