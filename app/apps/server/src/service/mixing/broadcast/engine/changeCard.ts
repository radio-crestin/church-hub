import { broadcastRun } from './broadcastRun'
import { recoverBroadcast } from './recoverBroadcast'
import { startBroadcast } from './startBroadcast'
import { stopBroadcast } from './stopBroadcast'
import { configureEngine } from '../../hostfx/engine/configureEngine'
import { DEFAULT_BUFFER_FRAMES } from '../../hostfx/engine/engineSettings'
import { readHostFxSettings } from '../../hostfx/settings/readHostFxSettings'
import { upsertHostFxSettings } from '../../hostfx/settings/upsertHostFxSettings'
import { mixingLogger } from '../../logger'
import { upsertConsoleAudioDevice } from '../../recordings/consoleAudioDevices'
import type { BroadcastCard } from '../types'

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

function saveConsoleCards(before: BroadcastCard, after: BroadcastCard): void {
  const ids = Object.keys({ ...before.consoles, ...after.consoles })
  for (const id of ids) {
    const device = after.consoles[id]
    if (!same(before.consoles[id], device)) {
      upsertConsoleAudioDevice(id, device ?? null)
    }
  }
}

/** The buffer both engines run with: Host FX's running chains take it now. */
async function saveBuffer(bufferFrames: number): Promise<void> {
  upsertHostFxSettings({
    interface: {
      ...readHostFxSettings().interface,
      bufferFrames:
        bufferFrames === DEFAULT_BUFFER_FRAMES ? null : bufferFrames,
    },
  })
  await configureEngine().catch((error: unknown) =>
    mixingLogger.warn('Host FX did not take the new buffer', {
      error: String(error),
    }),
  )
}

/**
 * The mix's sound card settings, saved where the recordings and Host FX read them. A running mix starts again on
 * them; one that can't keeps trying, as when its console connects.
 */
export async function changeCard(
  before: BroadcastCard,
  after: BroadcastCard,
): Promise<void> {
  saveConsoleCards(before, after)
  if (before.bufferFrames !== after.bufferFrames) {
    await saveBuffer(after.bufferFrames)
  }
  if (!broadcastRun().running) return
  await stopBroadcast()
  await startBroadcast().catch((error: unknown) => {
    mixingLogger.warn('Broadcast mix: it did not start on its new card', {
      error: String(error),
    })
    recoverBroadcast()
  })
}
