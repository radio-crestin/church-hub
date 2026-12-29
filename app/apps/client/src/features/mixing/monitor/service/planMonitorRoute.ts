import { readMixingTool } from '../../agents/service/readMixingTool'
import type { MonitorMixRef, MonitorPlan } from '../types'

/** What putting the mix on USB would change; nothing is written. */
export function planMonitorRoute(
  consoleId: string,
  mix: MonitorMixRef,
): Promise<MonitorPlan> {
  return readMixingTool<MonitorPlan>('monitor_routing_plan', {
    deviceId: consoleId,
    mix,
  })
}
