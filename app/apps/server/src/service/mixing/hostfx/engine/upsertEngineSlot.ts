import { activeEngineSlots } from './activeEngineSlots'
import { callEngine } from './callEngine'
import { engineSettings } from './engineSettings'
import { engineRunsAgain } from './recoverEngine'
import type { EngineSlot } from './types'

/**
 * Has the engine run the slot: a stopped engine (none ran, or the audio
 * process closed or died) learns this computer's settings first. A
 * comeback that gave up is over once a slot runs again.
 */
export async function upsertEngineSlot(slot: EngineSlot): Promise<void> {
  if (activeEngineSlots.size === 0)
    await callEngine('fx.configure', await engineSettings())
  await callEngine('fx.upsertSlot', { slot })
  engineRunsAgain()
}
