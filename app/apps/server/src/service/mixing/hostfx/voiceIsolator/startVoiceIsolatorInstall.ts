import { downloadVoiceIsolator } from './downloadVoiceIsolator'
import { installState } from './installState'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'
import { activeEngineSlots } from '../engine/activeEngineSlots'
import { callEngine } from '../engine/callEngine'
import { engineSettings } from '../engine/engineSettings'

async function install(): Promise<void> {
  await downloadVoiceIsolator()
  // A running engine learns where the files are now; one that starts later is told as it gets its first slot.
  if (activeEngineSlots.size > 0)
    await callEngine('fx.configure', engineSettings())
  mixingLogger.info('Host FX: the voice isolator is installed')
}

/** Starts downloading the voice isolator's files in the background (once at a time); pages hear `hostfx` when it ends. */
export function startVoiceIsolatorInstall(): void {
  if (installState.running) return
  installState.error = null
  installState.running = install()
    .catch((error) => {
      installState.error =
        error instanceof Error ? error.message : String(error)
      mixingLogger.error('Host FX: installing the voice isolator failed', {
        error: installState.error,
      })
    })
    .finally(() => {
      installState.running = null
      emitMixingEvent({ type: 'hostfx' })
    })
  emitMixingEvent({ type: 'hostfx' })
}
