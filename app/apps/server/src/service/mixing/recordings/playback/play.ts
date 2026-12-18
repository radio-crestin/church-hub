import { PLAYBACK_OWNER } from './playbackOwner'
import { type PlayOptions, playOnConsole } from './playOnConsole'
import type { PlaybackState } from './types'
import { MixingInputError } from '../../console/mixingErrors'
import type { ToolCaller } from '../../mcp/types'
import { claimRouting } from '../../routing/claimRouting'
import { releaseRouting } from '../../routing/releaseRouting'
import { currentConsole } from '../currentConsole'

/**
 * Plays tracks through the console: switches their channels to the USB returns (with a restore point the stop puts
 * back), then the audio process plays each track out the USB output of its channel. Refused while a recording or
 * another playback runs on the console: their routing changes must not cross.
 */
export async function play(
  options: PlayOptions,
  caller: ToolCaller,
): Promise<PlaybackState> {
  if (options.tracks.length === 0)
    throw new MixingInputError('No track to play.')
  const { session, key } = currentConsole()
  claimRouting(key, { ...PLAYBACK_OWNER, name: options.title })
  try {
    return await playOnConsole(options, caller, session.address.kind, key)
  } catch (error) {
    releaseRouting(PLAYBACK_OWNER)
    throw error
  }
}
