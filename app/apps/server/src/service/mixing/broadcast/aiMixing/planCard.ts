import type { AiMixingCard } from './types'
import { listAudioDevices } from '../../audio/listAudioDevices'
import type { AudioDevice } from '../../audio/types'
import { type PlanText, text } from '../../planText/planText'
import type { ConsoleAudioDevice } from '../../recordings/consoleAudioDevices'
import { getActiveConsole } from '../../tools/getActiveConsole'
import type { BroadcastCard } from '../types'

/** What Church Hub's engine takes, in samples. */
const BUFFER = { min: 16, max: 1024 }

export interface CardPlan {
  /** The card the chosen console will use, and the one it has now; null: as it is. */
  device: {
    consoleId: string
    now: ConsoleAudioDevice | null
    next: ConsoleAudioDevice
  } | null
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
 * the rate it was opened at, and the buffer. A card that isn't here, or no console to keep it for, is said.
 */
export async function planCard(
  card: AiMixingCard,
  now: BroadcastCard,
): Promise<CardPlan> {
  const left: PlanText[] = []
  const bufferFrames = Math.min(
    Math.max(card.bufferFrames, BUFFER.min),
    BUFFER.max,
  )
  const { console: active } = getActiveConsole()
  const named = card.deviceName ?? card.deviceId
  // The practice mixer always plays on its own card.
  if (!active || active.kind === 'practice') {
    if (named) left.push(text('aiMixing.left.noConsole', { card: named }))
    return { device: null, bufferFrames, left }
  }
  const found = cardHere(card, await listAudioDevices())
  if (!found) {
    if (named) left.push(text('aiMixing.left.card', { card: named }))
    return { device: null, bufferFrames, left }
  }
  const saved = now.consoles[active.id] ?? null
  const takesRate = found.sampleRates.includes(card.sampleRate)
  const next: ConsoleAudioDevice = {
    id: found.id,
    name: found.name,
    ...(saved?.id === found.id &&
      saved.channels && { channels: saved.channels }),
    ...(takesRate && { sampleRate: card.sampleRate }),
  }
  const same = JSON.stringify(saved) === JSON.stringify(next)
  return {
    device: same ? null : { consoleId: active.id, now: saved, next },
    bufferFrames,
    left,
  }
}
