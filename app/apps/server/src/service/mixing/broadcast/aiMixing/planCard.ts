import type { AiMixingCard } from './types'
import { listAudioDevices } from '../../audio/listAudioDevices'
import type { AudioDevice } from '../../audio/types'
import { type PlanText, text } from '../../planText/planText'
import type { ConsoleAudioDevice } from '../../recordings/consoleAudioDevices'
import type { BroadcastCard } from '../types'

/** What Church Hub's engine takes, in samples. */
const BUFFER = { min: 16, max: 1024 }

export interface CardPlan {
  /** The card the console will use; null: this computer doesn't have AI Mixing's, so it stays as it is. */
  device: ConsoleAudioDevice | null
  bufferFrames: number
  left: PlanText[]
}

/** AI Mixing's card among this computer's: by its id, else its name, else (none chosen there) the mixer's own. */
function cardHere(
  card: AiMixingCard,
  devices: AudioDevice[],
): AudioDevice | undefined {
  const { deviceId, deviceName } = card
  if (!deviceId && !deviceName) {
    return devices.find((d) => d.mixer && d.inputs > 0)
  }
  return (
    devices.find((d) => d.id === deviceId) ??
    devices.find((d) => d.name === deviceName && d.inputs > 0)
  )
}

/**
 * The sound card settings AI Mixing's mix ran on, for the console chosen here: the card where this computer has it,
 * the rate it was opened at, and the buffer. A card that isn't here is said.
 */
export async function planCard(
  card: AiMixingCard,
  now: BroadcastCard,
  consoleId: string,
): Promise<CardPlan> {
  const bufferFrames = Math.min(
    Math.max(card.bufferFrames, BUFFER.min),
    BUFFER.max,
  )
  const found = cardHere(card, await listAudioDevices())
  if (!found) {
    const named = card.deviceName ?? card.deviceId
    return {
      device: null,
      bufferFrames,
      left: named ? [text('aiMixing.left.card', { card: named })] : [],
    }
  }
  const saved = now.consoles[consoleId] ?? null
  return {
    device: {
      id: found.id,
      name: found.name,
      ...(saved?.id === found.id &&
        saved.channels && { channels: saved.channels }),
      ...(found.sampleRates.includes(card.sampleRate) && {
        sampleRate: card.sampleRate,
      }),
    },
    bufferFrames,
    left: [],
  }
}
