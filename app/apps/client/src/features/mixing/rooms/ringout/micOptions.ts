import type { TFunction } from 'i18next'

import { numberedLabel } from './numberedLabel'
import type { Stage } from '../../stage/types'
import type { MixState } from '../../types'

/**
 * The channels a mic can be rung out on: the stage's mics wired to a channel
 * first ("Ch 13 · Lead vocal"), then the console's other channels by their
 * names ("Ch 14 · Choir").
 */
export function micOptions(
  stage: Stage | undefined,
  mix: MixState | undefined,
  t: TFunction,
): { value: string; label: string }[] {
  const option = (channel: number, name: string | undefined) => ({
    value: String(channel),
    label: numberedLabel('channel', channel, name, t),
  })
  const mics = (stage?.mics ?? [])
    .flatMap((mic) => (mic.input ? [option(mic.input.channel, mic.name)] : []))
    .sort((a, b) => Number(a.value) - Number(b.value))
  const taken = new Set(mics.map((mic) => mic.value))
  const channels = (mix?.channels ?? [])
    .filter((strip) => !taken.has(String(strip.number)))
    .map((strip) => option(strip.number, strip.name))
  return [...mics, ...channels]
}
