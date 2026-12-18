import { namesFor } from './namesFor'
import type { ImportContext, ImportPlan, UsbSource } from './types'
import { usbSource } from './usbSource'
import { text } from '../../planText/planText'
import { listRecordings } from '../listRecordings'

/**
 * The newest recording made on this console before `date` whose saved USB routing maps some of `usbs` differently
 * from `now`: the routing may have changed since the take was recorded.
 */
export function routingThen(
  context: ImportContext,
  date: string,
  usbs: number[],
  now: Map<number, UsbSource>,
): ImportPlan['routingThen'] {
  const consoleId = context.device?.consoleId
  if (!consoleId) return undefined
  const names = namesFor(null, context.channelNames)
  const earlier = listRecordings().find(
    (r) =>
      r.device.consoleId === consoleId &&
      !r.imported &&
      r.routing.before?.kind === context.routingKind &&
      Object.keys(r.routing.before.values).length > 0 &&
      r.createdAt <= date,
  )
  const before = earlier?.routing.before
  if (!earlier || !before) return undefined
  const differs = usbs.flatMap((usb) => {
    const then = usbSource(context.routingKind, usb, before, names)
    const today = now.get(usb)
    // A send that carries another mix, or other channels: the text alone also changes with a channel's name.
    const changed =
      today &&
      ((then.mix ?? '') !== (today.mix ?? '') ||
        then.channels.join() !== today.channels.join())
    return changed
      ? [text('import.differs', { usb, then: then.what, now: today.what })]
      : []
  })
  return differs.length
    ? {
        recordingId: earlier.id,
        name: earlier.name,
        at: earlier.createdAt,
        differs,
      }
    : undefined
}
