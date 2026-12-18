import { activeEngineSlots } from './activeEngineSlots'
import { sendToEngine, stopEngine } from './engineProcess'
import { fakeEngine } from './fakeEngine'
import type { EngineSlot } from './types'

const fake = () => process.env.CHURCH_HUB_TEST_FAKE_AUDIO === 'true'

/**
 * One `fx.*` action on the Host FX audio engine: the audio daemon over stdio
 * (started on demand), or the in-process fake on e2e servers. The engine
 * runs only while a slot is active: removing the last slot stops it.
 */
export async function callEngine(
  action: string,
  args: unknown,
): Promise<unknown> {
  const result = fake()
    ? fakeEngine(action, args)
    : await sendToEngine(action, args)
  if (action === 'fx.upsertSlot') {
    activeEngineSlots.add((args as { slot: EngineSlot }).slot.id)
  }
  if (action === 'fx.removeSlot') {
    activeEngineSlots.delete(String((args as { id: string }).id))
    if (activeEngineSlots.size === 0 && !fake()) stopEngine()
  }
  return result
}
