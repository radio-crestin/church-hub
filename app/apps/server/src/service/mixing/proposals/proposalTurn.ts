import { MixingConflictError } from '../console/mixingErrors'

let deciding = false

/** One decision at a time (an Apply pressed twice, Apply all beside it): a second is refused, never applied twice. */
export async function inProposalTurn<T>(run: () => Promise<T>): Promise<T> {
  if (deciding) {
    throw new MixingConflictError(
      'Another proposal is being applied: try again in a moment',
    )
  }
  deciding = true
  try {
    return await run()
  } finally {
    deciding = false
  }
}
