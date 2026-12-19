import { prefixed, toBitmap } from './prefixed'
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
  /** Assigned to Main L/R (`mix/lr`, X Air). */
  lr?: boolean
  /** X Air: the input socket a channel takes (In01-In16, L, R, OFF): routing, so `mixing.setup`. */
  insrc?: string
  /** X Air: the USB return it plays when `rtnsw` is on (U01-U18; a return's pair): routing. */
  rtnsrc?: string
  /** X Air: plays its USB return instead of its input: routing. */
  rtnsw?: boolean
  /** X Air: the USB return's trim, dB. */
  rtntrim?: number
  /** X Air: the channel's automix group (OFF, X, Y) and weight (dB). */
  automix?: { group?: string; weight?: number }
}

/**
 * Show layout: names, colours, a balanced static mix, pan, DCA and mute
 * groups, stereo links, Main L/R assign; on an X Air also a channel's input,
 * USB return and automix (the console's routing needs `mixing.setup`:
 * writeChanges). AI Mixing: /mixing-channels.
 */
export function setChannels(
  channels: ChannelInput[],
  writer: ToolWriter,
): Promise<TrackedResult> {
  const changes: MixValue[] = channels.flatMap(
    ({
      target,
      pan,
      dcas,
      muteGroups,
      link,
      lr,
      insrc,
      rtnsrc,
      rtnsw,
      rtntrim,
      automix,
      ...values
    }) => [
      ...fieldChanges(target, {
        ...values,
        'mix/pan': pan,
        'mix/lr': lr,
        'config/insrc': insrc,
        'config/rtnsrc': rtnsrc,
        'preamp/rtnsw': rtnsw,
        'preamp/rtntrim': rtntrim,
        ...prefixed('automix', automix ?? {}),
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
