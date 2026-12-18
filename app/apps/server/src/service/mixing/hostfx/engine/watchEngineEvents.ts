import { activeEngineSlots } from './activeEngineSlots'
import { onAudioEvent } from '../../audio/audioSidecarClient'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'
import { keepPluginState } from '../chain/keepPluginState'
import { type EngineMeters, hostFxFrame } from '../meters/hostFxFrame'
import { emitHostFxMeterFrame } from '../meters/hostFxMeterFrames'
import { resetHostFxMeters } from '../meters/syncHostFxMeters'

/**
 * Follows the engine's events: its meters go to the pages watching them; an
 * installed plug-in's new state is saved with its slot; its state, a crash and a scan's end tell the Mixing pages
 * (`hostfx`); when the audio process stops, no slot runs any more.
 */
export function watchEngineEvents(): void {
  onAudioEvent((event) => {
    switch (event.event) {
      case 'fx.pluginState':
        keepPluginState(String(event.slot), String(event.effect), event.state)
        return
      case 'fx.meters':
        emitHostFxMeterFrame(hostFxFrame(event as unknown as EngineMeters))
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
        resetHostFxMeters()
        if (activeEngineSlots.size === 0) return
        activeEngineSlots.clear()
        emitMixingEvent({ type: 'hostfx' })
    }
  })
}
