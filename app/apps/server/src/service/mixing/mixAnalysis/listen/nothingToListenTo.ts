import { MixingConflictError } from '../../console/mixingErrors'

/** The refusal of a listen the console can give nothing of, with why. */
export const nothingToListenTo = (missing: string[]) =>
  new MixingConflictError(`Nothing to listen to. ${missing.join(' ')}`)
