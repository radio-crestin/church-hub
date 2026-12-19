import { AgentCliError } from '../service/mixing/agents/connect/runAgentCli'
import { audioErrorStatus } from '../service/mixing/audio/audioErrorStatus'
import { AudioProcessError } from '../service/mixing/audio/audioProcessError'
import {
  MixingConflictError,
  MixingInputError,
  MixingNotConnectedError,
  MixingNotFoundError,
  MixingPermissionError,
  MixingTooLargeError,
} from '../service/mixing/console/mixingErrors'

/** The HTTP status a Mixing refusal answers with. */
export function errorStatus(error: unknown): number {
  if (error instanceof MixingInputError) return 400
  if (error instanceof MixingPermissionError) return 403
  if (error instanceof MixingNotConnectedError) return 409
  if (error instanceof AudioProcessError) return audioErrorStatus(error)
  if (error instanceof MixingNotFoundError) return 404
  if (error instanceof MixingTooLargeError) return 413
  if (error instanceof MixingConflictError) return 409
  // The agent's own command failed: Church Hub is fine, the agent isn't.
  if (error instanceof AgentCliError) return 502
  return 500
}
