import { mixingRequest } from '../../service/mixingRequest'
import type { PlanText } from '../../types'

/** An out or USB send Church Hub relies on (server: service/mixing/routing/routingUsers.ts). */
export interface RoutingUser {
  address: string
  text?: PlanText
  speaker?: { name: string; room: string }
}

export function fetchRoutingUsers(): Promise<RoutingUser[]> {
  return mixingRequest<RoutingUser[]>('routing/users')
}
