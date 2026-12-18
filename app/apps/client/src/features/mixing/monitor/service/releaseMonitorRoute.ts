import { callMixingTool } from '../../agents/service/callMixingTool'
import type { MonitorMixRef } from '../types'

/** Takes the mix off USB: the console gets back what routing it overwrote. */
export function releaseMonitorRoute(
  consoleId: string,
  mix: MonitorMixRef,
): Promise<{ complete: boolean }> {
  return callMixingTool('monitor_routing_release', {
    deviceId: consoleId,
    mix,
  })
}
