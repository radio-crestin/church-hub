import { describeEffect } from './describeEffect'
import { skippedPlugins } from './skippedPlugins'
import { round } from '../effects/round'
import { recentEffectFaults } from '../engine/effectFaults'
import { liveEngineStatus } from '../engine/liveEngineStatus'
import { engineRecovery } from '../engine/recoverEngine'
import type { EngineStatus } from '../engine/statusTypes'
import { activeConsoleId } from '../slots/activeConsoleId'
import { readSlots } from '../store/readSlots'

function engineSummary(status: EngineStatus | null) {
  const recovery = engineRecovery()
  if (!status) {
    return {
      state: 'stopped' as const,
      message: null,
      device: null,
      recovery,
    }
  }
  const { device } = status
  return {
    recovery,
    state: status.state,
    message: status.message,
    device: device
      ? {
          id: device.id,
          sampleRate: device.sampleRate,
          bufferFrames: device.bufferFrames,
        }
      : null,
  }
}

/**
 * The chosen console's Host FX slots with their chains, and, while the
 * engine runs, each slot's and effect's live state: running, problem,
 * meters, CPU, latency; the installed plug-ins it skips while they are off
 * (pluginsOff); the effects it silenced and reset for a NaN in the last ten
 * minutes (faulted); the engine's comeback after its audio process died
 * (recovery). Reading never starts the engine.
 */
export async function describeSlots() {
  const slots = readSlots(activeConsoleId())
  const status = await liveEngineStatus()
  const sampleRate = status?.device?.sampleRate ?? 48000
  return {
    engine: engineSummary(status),
    slots: slots.map((slot) => {
      const live = status?.slots.find((s) => s.id === slot.slotId)
      const pluginsOff = skippedPlugins(slot.chain)
      return {
        slotId: slot.slotId,
        name: slot.name,
        kind: slot.kind,
        usb: { inputs: slot.engine.inputs, outputs: slot.engine.outputs },
        running: live?.active ?? false,
        problem: live?.problem ?? null,
        latencyMs: round(((live?.latency ?? 0) / sampleRate) * 1000),
        pluginsOff,
        faulted: recentEffectFaults(slot.slotId),
        chain: slot.chain.map((effect) =>
          describeEffect(
            effect,
            live?.effects.find((e) => e.id === effect.id),
            sampleRate,
            pluginsOff.includes(effect.id),
          ),
        ),
      }
    }),
  }
}
