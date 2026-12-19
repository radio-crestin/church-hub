import { MixingInputError } from '../../console/mixingErrors'

/** Every problem found in a room model, listed so they can be fixed in one go (REST answers 400). */
export class GeometryError extends MixingInputError {
  constructor(readonly problems: string[]) {
    super(
      `The room model has ${problems.length} problem(s):\n- ${problems.join('\n- ')}`,
    )
  }
}
