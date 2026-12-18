import { hostFxPingRoutingTool } from './hostFxPingRouting'
import { hostFxRoutingApplyTool } from './hostFxRoutingApply'
import { hostFxRoutingPlanTool } from './hostFxRoutingPlan'
import { hostFxRoutingRemoveTool } from './hostFxRoutingRemove'
import { hostFxRoutingStatusTool } from './hostFxRoutingStatus'

/** Host FX routing: the console routing that carries a slot's audio to this computer's effects and back. */
export const hostFxTools = [
  hostFxRoutingPlanTool,
  hostFxRoutingApplyTool,
  hostFxRoutingRemoveTool,
  hostFxRoutingStatusTool,
  hostFxPingRoutingTool,
] as const
