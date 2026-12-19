import { callMixingTool } from '../../agents/service/callMixingTool'
import type { MonitorMixRef, MonitorPlan } from '../types'

/** What putting the mix on USB would change; nothing is written. */
export function planMonitorRoute(
  consoleId: string,
  mix: MonitorMixRef,
): Promise<MonitorPlan> {
  return callMixingTool<MonitorPlan>('monitor_routing_plan', {
    deviceId: consoleId,
    mix,
  })
}
