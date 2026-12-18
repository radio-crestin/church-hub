import type { PlanText } from '../../planText/planText'
import type { EngineMapping, HostFxPlan } from '../types'

/** What an X Air send or insert routes: the engine's channels, the return strips, and what needs the person. */
export interface XairRouted {
  engine: EngineMapping
  returns: number[]
  occupied: PlanText[]
  needsChoice?: HostFxPlan['needsChoice']
  needsReturnChoice?: HostFxPlan['needsReturnChoice']
  /** The return feeds what feeds the effect: applying would make it feed itself. */
  loops?: PlanText[]
}
