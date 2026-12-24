import { convertMix } from './convert/convertMix'
import { planCard } from './planCard'
import type { AiMixingSetup } from './types'
import { MixingInputError } from '../../console/mixingErrors'
import { voiceIsolatorStatus } from '../../hostfx/voiceIsolator/voiceIsolatorStatus'
import { type PlanText, text } from '../../planText/planText'
import { broadcastTarget } from '../changes/broadcastTarget'
import { readBroadcastValue } from '../changes/readBroadcastValue'
import type { BroadcastValue } from '../changes/types'
import { callBroadcast } from '../engine/callBroadcast'
import { checkedSetup } from '../engine/checkedSetup'
import { readBroadcastState } from '../store/readBroadcastState'
import type { BroadcastConfig } from '../types'

export interface ImportPlan {
  config: BroadcastConfig
  /** What it writes, each only where it differs from now: empty when all of it is here already. */
  changes: BroadcastValue[]
  /** The card and buffer it sets; null where they stay. */
  card: { now: string | null; next: string; sampleRate: number | null } | null
  buffer: { now: number; next: number } | null
  /** What of AI Mixing's can't come, or works another way here. */
  left: PlanText[]
}

const usesIsolator = (config: BroadcastConfig) =>
  [...config.channels, ...config.groups, ...config.fx, config.master].some(
    (part) => part.inserts.some((i) => i.effect === 'voice-isolator'),
  )

/** What works another way in Church Hub, whatever the setup: said so nobody looks for it. */
function otherwise(setup: AiMixingSetup, config: BroadcastConfig): PlanText[] {
  return [
    ...(usesIsolator(config) && !voiceIsolatorStatus().installed
      ? [text('aiMixing.left.isolator')]
      : []),
    ...(setup.card ? [] : [text('aiMixing.left.noCardFile')]),
    ...(setup.card?.hostFxSlots
      ? [text('aiMixing.left.hostFx', { count: setup.card.hostFxSlots })]
      : []),
    ...(config.detect.enabled ? [text('aiMixing.left.quietLevels')] : []),
    text('aiMixing.left.output'),
    text('aiMixing.left.limiter'),
  ]
}

/**
 * What an import would do, and nothing done yet: AI Mixing's mix as Church Hub's, checked by the engine's own rules,
 * and the card settings it needs, each compared with what is here now.
 */
export async function importPlan(setup: AiMixingSetup): Promise<ImportPlan> {
  const now = readBroadcastState()
  if (setup.mix.channels.length === 0) {
    throw new MixingInputError(
      "AI Mixing's virtual mixer has no channels: there is nothing to import.",
      text('aiMixing.empty'),
    )
  }
  const { config, left } = convertMix(setup.mix, now.config.output)
  await checkedSetup(() => callBroadcast('validate', { config }))
  const card = setup.card && (await planCard(setup.card, now.card))
  const target = broadcastTarget()
  const wanted: BroadcastValue[] = [
    { target, param: 'config', value: JSON.stringify(config) },
  ]
  if (card?.device) {
    wanted.push({
      target,
      param: `card/${card.device.consoleId}`,
      value: JSON.stringify(card.device.next),
    })
  }
  if (card) {
    wanted.push({ target, param: 'bufferFrames', value: card.bufferFrames })
  }
  const changes = wanted.filter(
    (change) => readBroadcastValue(now, change) !== change.value,
  )
  const bufferNow = now.card.bufferFrames
  return {
    config,
    changes,
    card: card?.device
      ? {
          now: card.device.now?.name ?? null,
          next: card.device.next.name,
          sampleRate: card.device.next.sampleRate ?? null,
        }
      : null,
    buffer:
      card && card.bufferFrames !== bufferNow
        ? { now: bufferNow, next: card.bufferFrames }
        : null,
    left: [...left, ...(card?.left ?? []), ...otherwise(setup, config)],
  }
}
