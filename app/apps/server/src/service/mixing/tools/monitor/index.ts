import { monitorRoutingApplyTool } from './monitorRoutingApply'
import { monitorRoutingPlanTool } from './monitorRoutingPlan'
import { monitorRoutingReleaseTool } from './monitorRoutingRelease'
import { monitorRoutingStatusTool } from './monitorRoutingStatus'

/** Putting mixes on USB for Listen, and back. */
export const monitorTools = [
  monitorRoutingPlanTool,
  monitorRoutingApplyTool,
  monitorRoutingReleaseTool,
  monitorRoutingStatusTool,
] as const
