import { refuseClaimedRouting } from '../measure/routing/refuseClaimedRouting'
import { activeMixer } from '../mixers/activeMixer'
import type { MixValue } from '../types'

/**
 * A proposal's raw console addresses (`console` targets: routing, USB sends)
 * meet the live-service rule: refused while a recording runs or holds that
 * routing, or when Host FX or a monitor needs it (CH-268). A strip's own
 * parameters are not routing, and go through applyTracked's checks.
 */
export function refuseRecordingRouting(changes: MixValue[]): void {
  const raw = changes.filter((change) => change.target.kind === 'console')
  const consoleId = activeMixer()?.id
  if (raw.length === 0 || !consoleId) return
  refuseClaimedRouting(
    consoleId,
    raw.map((change) => ({ address: change.param, value: change.value })),
  )
}
