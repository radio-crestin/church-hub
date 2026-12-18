import { describeEffect } from './describeEffect'
import { round } from '../effects/round'
import { liveEngineStatus } from '../engine/liveEngineStatus'
import type { EngineStatus } from '../engine/statusTypes'
import { activeConsoleId } from '../slots/activeConsoleId'
import { readSlots } from '../store/readSlots'

function engineSummary(status: EngineStatus | null) {
  if (!status) {
    return {
      state: 'stopped' as const,
      message: 'No slot has effects: the engine runs only while one does.',
      device: null,
    }
  }
  const { device } = status
  return {
    state: status.state,
    message: status.message,
    device: device
      ? `${device.id} · ${device.sampleRate / 1000} kHz · ${device.bufferFrames} samples`
      : null,
  }
}

/**
 * The chosen console's Host FX slots with their chains, and, while the
 * engine runs, each slot's and effect's live state: running, problem,
 * meters, CPU, latency. Reading never starts the engine.
 */
export async function describeSlots() {
  const slots = readSlots(activeConsoleId())
  const status = await liveEngineStatus()
  const sampleRate = status?.device?.sampleRate ?? 48000
  return {
    engine: engineSummary(status),
    slots: slots.map((slot) => {
      const live = status?.slots.find((s) => s.id === slot.slotId)
      return {
        slotId: slot.slotId,
        name: slot.name,
        kind: slot.kind,
        usb: { inputs: slot.engine.inputs, outputs: slot.engine.outputs },
        running: live?.active ?? false,
        problem: live?.problem ?? null,
        latencyMs: round(((live?.latency ?? 0) / sampleRate) * 1000),
        chain: slot.chain.map((effect) =>
          describeEffect(
            effect,
            live?.effects.find((e) => e.id === effect.id),
            sampleRate,
          ),
        ),
      }
    }),
  }
}
