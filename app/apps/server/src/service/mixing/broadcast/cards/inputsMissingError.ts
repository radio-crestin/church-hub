import { MixingConflictError } from '../../console/mixingErrors'
import { text } from '../../planText/planText'
import type { InputDevice } from '../types'

/** None of a mix's sound inputs is plugged into this computer now. */
export class InputsMissingError extends MixingConflictError {
  constructor(inputs: InputDevice[]) {
    const names = inputs.map(({ name }) => `"${name}"`).join(', ')
    super(
      `Not plugged into this computer: ${names}`,
      text('card.inputsMissing', { names }),
    )
  }
}
