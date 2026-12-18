import { callMixingTool } from '../../agents/service/callMixingTool'
import type { MonitorMixRef } from '../types'

/** Puts the mix on USB as planned: one change, undoable. */
export function applyMonitorRoute(
  consoleId: string,
  mix: MonitorMixRef,
): Promise<{ complete: boolean; usbChannels: number[] }> {
  return callMixingTool('monitor_routing_apply', { deviceId: consoleId, mix })
}
