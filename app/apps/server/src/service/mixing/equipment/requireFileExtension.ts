import { extensionOf } from './extensionOf'
import { MixingInputError } from '../console/mixingErrors'

/** Refuses a file whose extension is not one of the allowed ones. */
export function requireFileExtension(name: string, allowed: string[]): void {
  if (allowed.includes(extensionOf(name))) return
  throw new MixingInputError(
    `${name}: a calibration or response file is ${allowed.join(', ')}`,
  )
}
