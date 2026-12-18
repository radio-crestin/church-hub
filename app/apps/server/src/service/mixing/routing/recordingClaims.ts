import { blockOf } from './blockOf'
import { listPendingRestores } from './listPendingRestores'
import { routingHolders } from './routingHolders'
import type { RoutingSnapshot } from './types'
import { xairAddress } from './xairAddresses'
import type { SlotClaim } from '../hostfx/types'
import { text } from '../planText/planText'
import { rawText } from '../planText/rawText'
import { listRecordings } from '../recordings/listRecordings'
import { getPlayback } from '../recordings/playback/currentPlayback'

/**
 * Recordings' hold on a console as claims, so the monitor and Host FX planners plan around it: a running recording
 * keeps the USB sends it records, the playback the USB returns it plays into, and routing either changed and has yet
 * to put back stays as it is now (`snapshot`) until it goes back.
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
  const nameOf = (id: string) => listRecordings(id)[0]?.name ?? id
  for (const point of listPendingRestores(consoleId)) {
    const recording = point.owner === 'recording'
    claims.push({
      slotId: `${point.owner}:${point.ownerId}`,
      name: point.label,
      holder: recording
        ? text('label.recordingHolder', {
            name: rawText(nameOf(point.ownerId)),
          })
        : text('label.playbackHolder'),
      requires: now(Object.keys(point.before)),
      engine: { inputs: [], outputs: [], passthrough: [] },
    })
  }
  const running = routingHolders.get(consoleId)
  if (running?.kind === 'recording') {
    const tracks = listRecordings(running.id)[0]?.tracks ?? []
    const sends = tracks.map((t) => t.index)
    claims.push({
      slotId: `recording:${running.id}:sends`,
      name: running.name,
      holder: text('label.recordingHolder', { name: rawText(running.name) }),
      requires: now(
        snapshot.kind === 'xair'
          ? sends.flatMap((usb) => [
              xairAddress.sendSource(usb),
              xairAddress.sendTap(usb),
            ])
          : [
              ...new Set(
                sends.map((usb) => `/config/routing/CARD/${blockOf(usb)}`),
              ),
            ],
      ),
      engine: { inputs: sends, outputs: [], passthrough: [] },
    })
  }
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
