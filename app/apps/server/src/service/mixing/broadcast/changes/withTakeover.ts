import { broadcastTarget } from './broadcastTarget'
import { targetMixerId } from './targetMixerId'
import type { BroadcastValue } from './types'
import { playingMixerId } from '../../mixers/virtual/playingMixerId'
import { readBroadcast } from '../store/readBroadcast'

/**
 * One virtual mixer plays at a time: switching another on switches the one that plays off, and what listened to it
 * (OBS, the stream) hears the new one; one that went nowhere leaves the new one its own output. Adds those changes to the caller's, so they are one group with one undo.
 */
export function withTakeover(changes: BroadcastValue[]): BroadcastValue[] {
  const playing = playingMixerId()
  const starts = changes.find(
    (change) =>
      change.param === 'enabled' &&
      change.value === true &&
      targetMixerId(change) !== playing,
  )
  const from = readBroadcast(playing)
  if (!starts || !from.live.enabled) return changes
  const next = targetMixerId(starts)
  const sets = (mixerId: string, params: string[]) =>
    changes.some(
      (c) => targetMixerId(c) === mixerId && params.includes(c.param),
    )
  const { output } = readBroadcast(next).config
  const heard = { ...from.config.output, backup: output.backup }
  return [
    ...changes,
    ...(sets(playing, ['enabled'])
      ? []
      : [{ target: broadcastTarget(playing), param: 'enabled', value: false }]),
    ...(heard.target === 'none' ||
    sets(next, ['output', 'config']) ||
    JSON.stringify(heard) === JSON.stringify(output)
      ? []
      : [
          {
            target: broadcastTarget(next),
            param: 'output',
            value: JSON.stringify(heard),
          },
        ]),
  ]
}
