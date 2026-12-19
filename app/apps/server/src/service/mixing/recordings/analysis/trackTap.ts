import { xairSendOf } from '../../routing/xairSendOf'
import type { Recording } from '../types'

/** The tap a recorded track's X Air USB send was at, from the routing the recording saved (with its changes). */
export function trackTap(
  recording: Recording,
  usb: number,
): string | undefined {
  const before = recording.routing.before
  if (before?.kind !== 'xair') return undefined
  const values = { ...before.values }
  for (const change of recording.routing.changed) {
    values[change.address] = change.value
  }
  const send = xairSendOf({ ...before, values }, usb)
  if (send.kind === 'channel' || send.kind === 'aux-return') return send.tap
  return send.kind === 'socket' || send.kind === 'aux-socket'
    ? 'AIN'
    : undefined
}
