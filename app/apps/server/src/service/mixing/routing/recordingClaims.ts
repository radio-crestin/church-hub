import { listPendingRestores } from './listPendingRestores'
import { routingHolders } from './routingHolders'
import { runningRecordingClaim } from './runningRecordingClaim'
import type { RoutingSnapshot } from './types'
import type { SlotClaim } from '../hostfx/types'
import { text } from '../planText/planText'
import { getPlayback } from '../recordings/playback/currentPlayback'

/**
 * Recordings' hold on a console as claims, so the monitor and Host FX planners plan around it: a running recording
 * keeps what it records (runningRecordingClaim), the playback the USB returns it plays into, and routing either
 * changed and has yet to put back stays as it is now (`snapshot`) until it goes back.
 */
export function recordingClaims(
  consoleId: string,
  snapshot: RoutingSnapshot,
): SlotClaim[] {
  const now = (addresses: string[]) =>
    Object.fromEntries(
      addresses.flatMap((address) => {
        const value = snapshot.values[address]
        return value === undefined ? [] : [[address, value]]
      }),
    )
  const claims: SlotClaim[] = []
  for (const point of listPendingRestores(consoleId)) {
    claims.push({
      slotId: `${point.owner}:${point.ownerId}`,
      name: point.label,
      holder: point.holder,
      requires: now(Object.keys(point.before)),
      engine: { inputs: [], outputs: [], passthrough: [] },
    })
  }
  const recording = runningRecordingClaim(consoleId, snapshot)
  if (recording) claims.push(recording)
  const running = routingHolders.get(consoleId)
  const playing = getPlayback()
  if (running?.kind === 'playback' && playing) {
    claims.push({
      slotId: 'playback:outputs',
      name: running.name,
      holder: text('label.playbackHolder'),
      requires: {},
      engine: {
        inputs: [],
        outputs: [...new Set(playing.tracks.map((t) => t.channel))],
        passthrough: [],
      },
    })
  }
  return claims
}
