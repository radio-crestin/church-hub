import { holderText } from '../../hostfx/plan/holderText'
import { readSlots } from '../../hostfx/store/readSlots'
import type { RestoreValue } from '../../hostfx/types'
import { readMonitorRoutings } from '../../monitor/store/readMonitorRoutings'
import { type PlanText, text } from '../../planText/planText'
import { rawText } from '../../planText/rawText'

/** A Host FX slot or a monitor on USB: who, what it needs kept, and what it wrote over. */
export interface ConsoleHolder {
  holder: PlanText
  requires: Record<string, string | number>
  restore: RestoreValue[]
}

/** The Host FX slots and the monitors on USB of this saved console; none when no saved console is chosen (they are kept per console). */
export function consoleHolders(consoleId: string | undefined): ConsoleHolder[] {
  if (!consoleId) return []
  return [
    ...readSlots(consoleId).map((slot) => ({
      holder: holderText(slot),
      requires: slot.requires,
      restore: slot.restore,
    })),
    ...readMonitorRoutings(consoleId).map((routing) => ({
      holder: text('label.monitorHolder', { what: rawText(routing.label) }),
      requires: routing.requires,
      restore: routing.restore,
    })),
  ]
}
