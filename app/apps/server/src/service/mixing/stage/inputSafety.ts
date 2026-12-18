import type { LiveInput } from './liveInput'
import type { StageMic } from './types'

/** Warnings for one channel: phantom off on a condenser, on for a ribbon, one preamp shared by channels. */
export function inputSafety(live: LiveInput, mics: StageMic[]): string[] {
  const where = `Ch ${live.channel}${live.input ? ` (input ${live.input})` : ''}`
  return [
    ...mics.flatMap((mic) => [
      ...(mic.micType === 'condenser' && live.phantom === false
        ? [
            `${mic.name} is a condenser on ${where}, and phantom power is off there: it will be silent or thin. Check before switching it on.`,
          ]
        : []),
      ...(mic.micType === 'ribbon' && live.phantom === true
        ? [
            `${mic.name} is a ribbon mic on ${where}, and phantom power is on there: switch it off before plugging a ribbon in.`,
          ]
        : []),
    ]),
    ...(live.sharesInputWith?.length
      ? [
          `${where} shares its input with ${live.sharesInputWith.map((c) => `Ch ${c}`).join(', ')}: gain and phantom change on all of them.`,
        ]
      : []),
    ...(live.note ? [`${where}: ${live.note}`] : []),
  ]
}
