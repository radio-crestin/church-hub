import { type PlanText, text } from '../../planText/planText'
import { usbText } from '../../planText/usbText'
import { listPendingRestores } from '../../routing/listPendingRestores'
import { runningRecordingClaim } from '../../routing/runningRecordingClaim'
import type { RoutingSnapshot } from '../../routing/types'

/**
 * What a monitor's plan should say about Recordings: a recording running records the monitor on the USB sends it
 * shares, and a restore point still pending would put back routing the monitor depends on, taking it off USB.
 */
export function recordingWarnings(
  consoleId: string,
  snapshot: RoutingSnapshot,
  plan: { usbChannels: number[]; requires: Record<string, string | number> },
): PlanText[] {
  const warnings: PlanText[] = []
  const recording = runningRecordingClaim(consoleId, snapshot)
  const recorded = recording
    ? plan.usbChannels.filter((usb) => recording.engine.inputs.includes(usb))
    : []
  if (recording?.holder && recorded.length) {
    warnings.push(
      text('warning.monitorRecorded', {
        usb: usbText(recorded),
        holder: recording.holder,
      }),
    )
  }
  for (const point of listPendingRestores(consoleId)) {
    const undone = Object.entries(plan.requires).some(
      ([address, value]) =>
        address in point.before &&
        String(point.before[address]) !== String(value),
    )
    if (undone) {
      warnings.push(
        text('warning.monitorPendingRestore', { holder: point.holder }),
      )
    }
  }
  return warnings
}
