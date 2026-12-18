import { activeEngineSlots } from './activeEngineSlots'
import { fakeEngine } from './fakeEngine'
import type { EngineSlot } from './types'
import { audioRequest } from '../../audio/audioSidecarClient'

const fake = () => process.env.CHURCH_HUB_TEST_FAKE_AUDIO === 'true'

/**
 * One `fx.*` action on the Host FX engine: the `fx` module of the audio
 * process (docs/audio-process.md), started on demand by the shared client,
 * or the in-process fake on e2e servers. The engine runs only while a slot is
 * active; with none, the audio process holds no stream and the client closes
 * it once idle. Rejects with an AudioProcessError.
 */
export async function callEngine(
  action: string,
  args: unknown,
): Promise<unknown> {
  const result = fake()
    ? fakeEngine(action, args)
    : await audioRequest(action, args as Record<string, unknown>)
  if (action === 'fx.upsertSlot') {
    activeEngineSlots.add((args as { slot: EngineSlot }).slot.id)
  }
  if (action === 'fx.removeSlot') {
    activeEngineSlots.delete(String((args as { id: string }).id))
  }
  return result
}
