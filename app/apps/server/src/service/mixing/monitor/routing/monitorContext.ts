import { monitorClaims } from './monitorClaims'
import { slotContext } from '../../hostfx/slots/slotContext'
import type { PlanContext } from '../../hostfx/types'

/** What a monitor's plan must respect: every Host FX slot, the other monitors, the preacher's channel. */
export function monitorContext(consoleId: string, mixKey: string): PlanContext {
  const context = slotContext(consoleId, `monitor:${mixKey}`)
  return {
    ...context,
    otherSlots: [
      ...(context.otherSlots ?? []),
      ...monitorClaims(consoleId, mixKey),
    ],
  }
}
