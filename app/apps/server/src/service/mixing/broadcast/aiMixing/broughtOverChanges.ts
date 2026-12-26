import { convertMix } from './convert/convertMix'
import { planCard } from './planCard'
import type { AiMixingSetup } from './types'
import { voiceIsolatorStatus } from '../../hostfx/voiceIsolator/voiceIsolatorStatus'
import { playingMixerId } from '../../mixers/virtual/playingMixerId'
import { type PlanText, text } from '../../planText/planText'
import { broadcastTarget } from '../changes/broadcastTarget'
import { readBroadcastValue } from '../changes/readBroadcastValue'
import type { BroadcastValue } from '../changes/types'
import { callBroadcast } from '../engine/callBroadcast'
import { checkedSetup } from '../engine/checkedSetup'
import { readBroadcastState } from '../store/readBroadcastState'
import type { BroadcastConfig } from '../types'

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
    text('aiMixing.left.limiter'),
  ]
}

/**
 * What bringing AI Mixing's setup over writes, each only where it differs from now, and what of it can't come: its
 * mix as Church Hub's, checked by the engine's own rules, and the card settings it needs for the console chosen here.
 */
export async function broughtOverChanges(
  setup: AiMixingSetup,
  consoleId: string,
): Promise<{ changes: BroadcastValue[]; left: PlanText[] }> {
  const now = readBroadcastState()
  const { config, left } = convertMix(setup.mix, now.config.output)
  await checkedSetup(() => callBroadcast('validate', { config }))
  const card = setup.card && (await planCard(setup.card, now.card, consoleId))
  const target = broadcastTarget(playingMixerId())
  const wanted: BroadcastValue[] = []
  if (card?.device) {
    wanted.push({
      target,
      param: `card/${consoleId}`,
      value: JSON.stringify(card.device),
    })
  }
  if (card) {
    wanted.push({ target, param: 'bufferFrames', value: card.bufferFrames })
  }
  // Last: Undo names the last one, so it says the setup, not its buffer.
  wanted.push({ target, param: 'config', value: JSON.stringify(config) })
  return {
    changes: wanted.filter(
      (change) => readBroadcastValue(now, change) !== change.value,
    ),
    left: [...left, ...(card?.left ?? []), ...otherwise(setup, config)],
  }
}
