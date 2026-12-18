import type { MonitorEnd, MonitorEndCode } from './types'
import { MixingInputError } from '../../console/mixingErrors'

/** A stream refused for a reason the listener is told by its code. */
export class MonitorRefusal extends MixingInputError {
  constructor(
    override readonly code: MonitorEndCode,
    message: string,
  ) {
    super(message, code)
  }

  get end(): MonitorEnd {
    return { code: this.code, message: this.message }
  }
}
