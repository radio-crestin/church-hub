import type { EnginePing, EngineSlot } from './types'

/** The round trip the fake engine reports. */
const FAKE_ROUND_TRIP_MS = 4.1
const SAMPLE_RATE = 48000

const slots = new Map<string, EngineSlot>()

/**
 * An in-process stand-in for the audio daemon, for e2e servers only
 * (`CHURCH_HUB_TEST_FAKE_AUDIO=true`): it keeps slots, and its ping answers a
 * fixed round trip, so the specs run without the binary or a sound card.
 */
export function fakeEngine(action: string, args: unknown): unknown {
  const input = (args ?? {}) as Record<string, unknown>
  switch (action) {
    case 'fx.status':
      return { state: 'running', slots: [...slots.values()] }
    case 'fx.upsertSlot': {
      const slot = input.slot as EngineSlot
      slots.set(slot.id, slot)
      return { state: 'running', slots: [...slots.values()] }
    }
    case 'fx.removeSlot':
      slots.delete(String(input.id))
      return { state: 'running', slots: [...slots.values()] }
    case 'fx.ping': {
      if (!slots.has(String(input.slot)))
        throw new Error(`No slot "${input.slot}"`)
      const samples = Math.round((FAKE_ROUND_TRIP_MS / 1000) * SAMPLE_RATE)
      return {
        roundTrip: {
          samples,
          ms: FAKE_ROUND_TRIP_MS,
          sampleRate: SAMPLE_RATE,
          bufferSize: 64,
        },
        confidence: 1,
        inverted: false,
        pluginLatency: 0,
        totalMs: FAKE_ROUND_TRIP_MS,
      } satisfies EnginePing
    }
    default:
      throw new Error(`Unknown audio engine action: ${action}`)
  }
}
