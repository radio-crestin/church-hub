import { toBitmap } from './prefixed'
import type { ToolWriter } from './types'
import { fieldChanges, writeChanges } from './writeFields'
import type { TrackedResult } from '../changes/types'
import type { MixValue, StripTarget } from '../types'

export interface ChannelInput {
  target: StripTarget
  name?: string
  /** The console's colour names (OFF, RD, GN, YE, BL, MG, CY, WH; …i inverted). */
  color?: string
  on?: boolean
  /** dB. */
  level?: number
  /** -100 (left) to 100 (right). */
  pan?: number
  /** The DCA groups it belongs to, 1-based: all of them, replacing the old. */
  dcas?: number[]
  /** The mute groups it belongs to, 1-based. */
  muteGroups?: number[]
  /** Links this odd channel with the next (a stereo pair). */
  link?: boolean
}

/** Show layout: names, colours, a balanced static mix, pan, DCA and mute groups, stereo links. AI Mixing: /mixing-channels. */
export function setChannels(
  channels: ChannelInput[],
  writer: ToolWriter,
): Promise<TrackedResult> {
  const changes: MixValue[] = channels.flatMap(
    ({ target, pan, dcas, muteGroups, link, ...values }) => [
      ...fieldChanges(target, {
        ...values,
        'mix/pan': pan,
        'grp/dca': toBitmap(dcas),
        'grp/mute': toBitmap(muteGroups),
      }),
      ...(link === undefined || target.kind !== 'channel'
        ? []
        : [
            {
              target: { kind: 'console' as const },
              param: `/config/chlink/${target.number}-${target.number + 1}`,
              value: link,
            },
          ]),
    ],
  )
  return writeChanges(changes, writer)
}
