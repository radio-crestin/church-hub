import { activeEngineSlots } from './activeEngineSlots'
import { onAudioEvent } from '../../audio/audioSidecarClient'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'
import { keepPluginState } from '../chain/keepPluginState'

/**
 * Follows the engine's events: an installed plug-in's new state is saved
 * with its slot; its state, a crash and a scan's end tell the Mixing pages
 * (`hostfx`); when the audio process stops, no slot runs any more.
 */
export function watchEngineEvents(): void {
  onAudioEvent((event) => {
    switch (event.event) {
      case 'fx.pluginState':
        keepPluginState(String(event.slot), String(event.effect), event.state)
        return
      case 'fx.pluginCrashed':
        mixingLogger.warn('Host FX: a plug-in crashed', event)
        emitMixingEvent({ type: 'hostfx' })
        return
      case 'fx.state':
      case 'fx.scanDone':
        emitMixingEvent({ type: 'hostfx' })
        return
      case 'process.exited':
        if (activeEngineSlots.size === 0) return
        activeEngineSlots.clear()
        emitMixingEvent({ type: 'hostfx' })
    }
  })
}
