import type { Said } from './said'
import { MixingInputError } from '../console/mixingErrors'

/** A measurement refused for a reason the app can say in the person's language. */
export class SaidInputError extends MixingInputError {
  constructor(readonly said: Said) {
    super(said.text)
  }
}
