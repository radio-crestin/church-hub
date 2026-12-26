import type { MixStrip, MixValue } from '~/features/mixing/types'
import { stripTarget } from '~/features/mixing/utils/stripTarget'
import { setsRowOf } from './values'

/**
 * The strips an automation's editor shows: the channels the sound tech named
 * (every channel when none is, or when asked for all) and the main volume,
 * with whatever else the automation already sets.
 */
export function shownStrips(
  strips: MixStrip[],
  values: MixValue[],
  everyChannel: boolean,
): MixStrip[] {
  const channels = strips.filter(({ kind }) => kind === 'channel')
  const named = channels.filter(({ name }) => name.trim() !== '')
  const wanted = new Set(
    everyChannel || named.length === 0 ? channels : named,
  )
  return strips.filter(
    (strip) =>
      strip.kind === 'main' ||
      wanted.has(strip) ||
      setsRowOf(values, stripTarget(strip)),
  )
}
