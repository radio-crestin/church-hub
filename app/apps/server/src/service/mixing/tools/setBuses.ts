import type { ToolWriter } from './types'
import { fieldChanges, type MixFields, writeChanges } from './writeFields'
import type { TrackedResult } from '../changes/types'
import type { MixValue } from '../types'

export interface BusInput {
  number: number
  name?: string
  color?: string
  on?: boolean
  /** dB. */
  level?: number
  pan?: number
  /** Links this odd bus with the next (a stereo pair). */
  link?: boolean
  /** Any other parameter of the bus by its path (`mix/01/level` into matrix 1, `dyn/on`). */
  values?: MixFields
}

/** Bus structure: names, levels, stereo links, matrix sends. AI Mixing: /mixing-busses. */
export function setBuses(
  buses: BusInput[],
  writer: ToolWriter,
): Promise<TrackedResult> {
  const changes: MixValue[] = buses.flatMap(
    ({ number, pan, link, values, ...main }) => [
      ...fieldChanges(
        { kind: 'bus', number },
        { ...main, 'mix/pan': pan, ...values },
      ),
      ...(link === undefined
        ? []
        : [
            {
              target: { kind: 'console' as const },
              param: `/config/buslink/${number}-${number + 1}`,
              value: link,
            },
          ]),
    ],
  )
  return writeChanges(changes, writer)
}
