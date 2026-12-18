import { listPendingRestores } from './listPendingRestores'
import { refuseWhileRecording } from './refuseWhileRecording'
import { MixingConflictError } from '../console/mixingErrors'
import { text } from '../planText/planText'

const slashed = (address: string) =>
  address.startsWith('/') ? address : `/${address}`

/**
 * Refuses writes to a console while Recordings holds it: a console setup's apply or undo (CH-291), a measurement's
 * test routing or its mic input (CH-294). Refused while a recording or the playback runs on it (a channel moved, a
 * strip muted or a USB routing changed would change what a track records or plays into), or when the writes touch
 * routing a recording or playback changed and has yet to put back (putting it back would then undo them). The
 * refusal names the holder (409 `data.text`).
 */
export function refuseOverRecordings(
  consoleId: string,
  addresses: string[],
): void {
  refuseWhileRecording(consoleId)
  const written = new Set(addresses.map(slashed))
  for (const point of listPendingRestores(consoleId)) {
    const held = Object.keys(point.before).filter((a) => written.has(a))
    if (held.length === 0) continue
    throw new MixingConflictError(
      `${point.label} changed ${held.join(', ')} and hasn't put it back yet: put it back or leave it as it is (Mixing › Recordings) first.`,
      text('busy.restorePending', {
        holder: point.holder,
        list: held.join(', '),
      }),
    )
  }
}
