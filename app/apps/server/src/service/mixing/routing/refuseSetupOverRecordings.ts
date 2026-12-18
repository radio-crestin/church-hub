import { listPendingRestores } from './listPendingRestores'
import { routingBusyError } from './routingBusyError'
import { routingHolders } from './routingHolders'
import { MixingConflictError } from '../console/mixingErrors'
import { text } from '../planText/planText'
import { currentConsole } from '../recordings/currentConsole'

const slashed = (address: string) =>
  address.startsWith('/') ? address : `/${address}`

/**
 * Refuses a console setup's writes (its apply or undo, CH-291) while Recordings holds the console: a recording or the
 * playback running on it (a channel moved to another input would change what a track records or plays into), or
 * routing a recording or playback changed and has yet to put back, when the setup writes one of those addresses
 * (putting it back would then undo the setup's value). The refusal names the holder (409 `data.text`).
 */
export function refuseSetupOverRecordings(addresses: string[]): void {
  const { key } = currentConsole()
  const running = routingHolders.get(key)
  if (running) throw routingBusyError(running)
  const written = new Set(addresses.map(slashed))
  for (const point of listPendingRestores(key)) {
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
