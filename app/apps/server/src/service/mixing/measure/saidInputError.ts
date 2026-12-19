import type { Said } from './said'
import { MixingInputError } from '../console/mixingErrors'

/** A measurement refused for a reason the app can say in the person's language (its `said`). */
export class SaidInputError extends MixingInputError {
  constructor(note: Said) {
    super(note.text, note.said)
  }
}
