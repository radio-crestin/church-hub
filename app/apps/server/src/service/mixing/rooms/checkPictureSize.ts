import { MixingInputError } from '../console/mixingErrors'

const MAX_PICTURE_BYTES = 40 * 1024 * 1024

/** Refuses an empty picture, or one over 40 MB. */
export function checkPictureSize(bytes: number): void {
  if (bytes === 0) throw new MixingInputError('The picture is empty')
  if (bytes > MAX_PICTURE_BYTES) {
    throw new MixingInputError('The picture is larger than 40 MB')
  }
}
