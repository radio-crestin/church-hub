import { getPlayback } from './currentPlayback'
import { endPlayback } from './endPlayback'
import { PLAYBACK_OWNER } from './playbackOwner'
import { inPlaybackTurn } from './playbackTurns'
import { type PlayOptions, playOnConsole } from './playOnConsole'
import type { PlaybackState } from './types'
import { MixingInputError } from '../../console/mixingErrors'
import type { ToolCaller } from '../../mcp/types'
import { writerOf } from '../../mcp/writerOf'
import { putBackLeftoverRouting } from '../../measure/routing/putBackLeftoverRouting'
import { endListening } from '../../mixAnalysis/listen/endListening'
import { claimRouting } from '../../routing/claimRouting'
import { releaseRouting } from '../../routing/releaseRouting'
import { currentConsole } from '../currentConsole'

/**
 * Plays tracks through the console: switches their channels to the USB returns (with a restore point the stop puts
 * back), then the audio process plays each track out the USB output of its channel. Refused while a recording or a
 * measurement runs on the console, or another playback unless it `replaces` it (that one is stopped first, its
 * channels put back): their routing changes must not cross. A test routing an interrupted measurement left is put back
 * first.
 */
export function play(
  options: PlayOptions,
  caller: ToolCaller,
): Promise<PlaybackState> {
  return inPlaybackTurn(() => playNow(options, caller))
}

async function playNow(
  options: PlayOptions,
  caller: ToolCaller,
): Promise<PlaybackState> {
  if (options.tracks.length === 0)
    throw new MixingInputError('No track to play.')
  const before = getPlayback()
  if (options.replaces && before && before.status !== 'stopped') {
    await endPlayback(
      writerOf(caller, `"${before.title}" stopped for "${options.title}"`),
    )
  }
  const { session, key } = currentConsole()
  // An agent's listen gives way: a person never waits for one.
  await endListening()
  claimRouting(key, { ...PLAYBACK_OWNER, name: options.title })
  try {
    await putBackLeftoverRouting()
    return await playOnConsole(options, caller, session.address.kind, key)
  } catch (error) {
    releaseRouting(PLAYBACK_OWNER)
    throw error
  }
}
