import { listPendingRestores } from './listPendingRestores'
import { routingHolders } from './routingHolders'
import { upsertRoutingRestore } from './upsertRoutingRestore'
import { emitMixingEvent } from '../mixingEvents'
import type { MixParamValue } from '../types'

/**
 * Hands a value another holder (a monitor) would put back to the recording running on the console: it goes into
 * the recording's restore point, so the recording keeps what it records and puts the value back when it ends. A
 * value the point already holds is kept: it is older.
 */
export function handToRecording(
  consoleId: string,
  address: string,
  value: MixParamValue,
): void {
  const running = routingHolders.get(consoleId)
  if (running?.kind !== 'recording') {
    throw new Error(`No recording runs on console ${consoleId}`)
  }
  const point = listPendingRestores(consoleId).find(
    (p) => p.owner === 'recording' && p.ownerId === running.id,
  )
  if (point && address in point.before) return
  upsertRoutingRestore({
    consoleId,
    label: point?.label ?? `Recording "${running.name}"`,
    before: {
      ...point?.before,
      [address]: typeof value === 'boolean' ? Number(value) : value,
    },
    owner: 'recording',
    ownerId: running.id,
    recordingId: running.id,
    createdAt: point?.createdAt ?? new Date().toISOString(),
  })
  if (!point) emitMixingEvent({ type: 'recordings' })
}
