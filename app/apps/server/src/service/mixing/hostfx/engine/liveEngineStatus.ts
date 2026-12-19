import { activeEngineSlots } from './activeEngineSlots'
import { callEngine } from './callEngine'
import type { EngineStatus } from './statusTypes'

/** The engine's status while it runs a slot; null when it runs none (reading never starts it). */
export async function liveEngineStatus(): Promise<EngineStatus | null> {
  if (activeEngineSlots.size === 0) return null
  return (await callEngine('fx.status', {})) as EngineStatus
}
